import { KITCHEN_NOUNS, KITCHEN_SHORT, KITCHEN_TERMS } from '../data/kitchenWords';

/**
 * A small, careful spell checker for recipe text. It only flags a word when the word is not in
 * any dictionary AND there is a close real word to suggest. It never changes anything by itself.
 */

export type Dict = { known: Set<string>; priority: Set<string>; byLen: Map<number, string[]> };
export type Issue = { word: string; start: number; end: number; line: number; suggestions: string[] };

const split = (s: string) => s.split(/\s+/).filter(Boolean);

let cached: Dict | null = null;

/** Build the dictionary. The big general list loads only on first use. */
export function buildDict(general: string[], extra: Iterable<string> = []): Dict {
  const known = new Set<string>();
  const priority = new Set<string>();
  for (const w of general) known.add(w);
  for (const w of split(KITCHEN_NOUNS)) {
    for (const f of [w, `${w}s`, `${w}es`, `${w.replace(/y$/, 'ies')}`]) {
      known.add(f);
      priority.add(f);
    }
  }
  for (const w of [...split(KITCHEN_TERMS), ...split(KITCHEN_SHORT)]) {
    known.add(w);
    priority.add(w);
  }
  for (const w of extra) known.add(w.toLowerCase());
  const byLen = new Map<number, string[]>();
  for (const w of known) {
    if (w.length < 3) continue;
    const a = byLen.get(w.length);
    if (a) a.push(w);
    else byLen.set(w.length, [w]);
  }
  return { known, priority, byLen };
}

export function getDict(extra: Iterable<string> = []): Dict {
  if (!cached) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GENERAL_WORDS } = require('../data/generalWords') as { GENERAL_WORDS: string };
    cached = buildDict(split(GENERAL_WORDS));
  }
  if (!extra) return cached;
  const more = [...extra];
  if (!more.length) return cached;
  const known = new Set(cached.known);
  for (const w of more) known.add(w.toLowerCase());
  return { ...cached, known };
}

/** Damerau-Levenshtein distance, giving up early once it exceeds max. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (prev2[j - 2] ?? Infinity) + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2.length = 0;
    prev2.push(...prev);
    prev = cur;
  }
  return prev[b.length];
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
function adjacent(a: string, b: string): boolean {
  for (let r = 0; r < ROWS.length; r++) {
    const i = ROWS[r].indexOf(a);
    if (i < 0) continue;
    for (const rr of [r - 1, r, r + 1]) {
      const j = ROWS[rr]?.indexOf(b) ?? -1;
      if (j >= 0 && Math.abs(j - i) <= (rr === r ? 1 : 1) && !(rr === r && j === i)) return true;
    }
  }
  return false;
}

/** Lower is better: edit distance first, then same-length fixes and neighbouring-key typos. */
function score(w: string, c: string, d: number, priority: boolean): number {
  let s = d * 10 - (priority ? 2 : 0);
  if (c.length !== w.length) s += 1;
  else {
    let k = 0;
    while (k < w.length && w[k] === c[k]) k++;
    if (k < w.length && adjacent(w[k], c[k])) s -= 1;
  }
  return s;
}

export function suggest(word: string, dict: Dict, limit = 3): string[] {
  const w = word.toLowerCase();
  const max = w.length >= 8 ? 2 : 1;
  const found: { w: string; d: number; p: boolean; s: number }[] = [];
  for (let len = w.length - max; len <= w.length + max; len++) {
    for (const c of dict.byLen.get(len) ?? []) {
      if (c[0] !== w[0] && max === 1 && c.length !== w.length) continue; // a wrong first letter is rare
      const d = distance(w, c, max);
      if (d <= max) found.push({ w: c, d, p: dict.priority.has(c), s: score(w, c, d, dict.priority.has(c)) });
    }
  }
  found.sort((x, y) => x.s - y.s || Number(y.p) - Number(x.p) || x.w.localeCompare(y.w));
  return found.slice(0, limit).map((f) => f.w);
}

/** Keep the original word's capitalisation on the replacement. */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

/** Find likely misspellings in a block of text (one issue per word occurrence). */
export function check(text: string, dict: Dict): Issue[] {
  const issues: Issue[] = [];
  const lines = text.split('\n');
  let offset = 0;
  lines.forEach((line, li) => {
    const re = /[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]/g;
    let m: RegExpExecArray | null;
    let first = true;
    while ((m = re.exec(line))) {
      const word = m[0];
      const atLineStart = first;
      first = false;
      const before = line[m.index - 1];
      const after = line[m.index + word.length];
      if (word.length < 4) continue;
      if (/[0-9/]/.test(before ?? '') || /[0-9]/.test(after ?? '')) continue; // part of 2T, 1/2c, 350F
      if (word === word.toUpperCase()) continue; // AP, MSG, EVOO
      const lower = word.toLowerCase();
      if (!atLineStart && word[0] !== lower[0]) continue; // a name in the middle of a line (Ruth, Servatii)
      if (word.includes("'")) continue;
      if (dict.known.has(lower)) continue;
      const s = suggest(lower, dict);
      if (!s.length) continue;
      issues.push({ word, start: offset + m.index, end: offset + m.index + word.length, line: li, suggestions: s.map((x) => matchCase(word, x)) });
    }
    offset += line.length + 1;
  });
  return issues;
}

export function applyFix(text: string, issue: Issue, replacement: string): string {
  return text.slice(0, issue.start) + replacement + text.slice(issue.end);
}
