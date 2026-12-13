#!/usr/bin/env node
// Handwriting bake-off: reads each recipe photo with several AI models and compares
// accuracy, cost and speed. Needs Node 18+. No packages to install.
//
//   ANTHROPIC_API_KEY=... GEMINI_API_KEY=... OPENAI_API_KEY=... node bakeoff.mjs ./cards
//
// ./cards holds photos (cardname.jpg / .png) and, optionally, cardname.txt with the
// correct text typed out. With a .txt the script scores accuracy; without one you
// compare the replies side by side in report.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PROMPT = `You are reading a photo of a recipe (handwritten, typed, or printed, such as a recipe card, notebook page or cookbook page).
Transcribe it faithfully into JSON. Do not invent amounts or steps. If a word is unreadable, write [unclear].
Return ONLY one JSON object with these keys:
{"title": string, "description": string, "category": string, "servings": string, "prepTime": string, "cookTime": string,
 "ingredients": string[], "steps": string[], "variations": [{"title": string, "lines": string[]}], "notes": string, "source": string}
Rules: one ingredient per array item with its amount (e.g. "2 cups flour"). One step per array item, without numbering.
If the recipe has sections (e.g. "Crust", "Filling"), add an item starting with "# " before that section's lines, like "# Crust".
variations are alternate versions written on the card (e.g. "Chocolate icing"): one object per variation with a short title and one line per option; use [] if none.
category is one of: Breakfast, Mains, Sides, Soups, Salads, Breads, Desserts, Canning, Drinks, Other.
source is who the recipe is from if written on the card (e.g. "Grandma Ruth"), otherwise "". Use "" for anything not present.`;

const MAX_BYTES = 3_500_000; // keeps base64 under every provider's image limit

// ---------- scoring ----------
export const words = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9¼-¾\s/.]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

export function editDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Word accuracy 0..1 against the typed-out truth (order-sensitive). */
export function accuracy(truthText, gotText) {
  const t = words(truthText);
  const g = words(gotText);
  if (!t.length) return null;
  return Math.max(0, 1 - editDistance(t, g) / t.length);
}

export function flatten(recipe) {
  const lines = [recipe.title, ...(recipe.ingredients ?? []), ...(recipe.steps ?? [])];
  for (const v of recipe.variations ?? []) lines.push(v.title, ...(v.lines ?? []));
  lines.push(recipe.notes ?? '');
  return lines.filter(Boolean).join('\n');
}

export function parseJsonReply(text) {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) throw new Error('no JSON in reply');
  return JSON.parse(text.slice(s, e + 1));
}

// ---------- providers ----------
async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

const callers = {
  async anthropic(model, b64, mime) {
    const r = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, {
      model, max_tokens: 8000,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data: b64 } }, { type: 'text', text: PROMPT }] }],
    });
    if (r.stop_reason === 'max_tokens' || r.stop_reason === 'refusal') throw new Error(`stopped: ${r.stop_reason}`);
    return { text: (r.content ?? []).filter((x) => x.type === 'text').map((x) => x.text).join('\n'), inTok: r.usage?.input_tokens ?? 0, outTok: r.usage?.output_tokens ?? 0 };
  },
  async gemini(model, b64, mime) {
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY }, {
      contents: [{ parts: [{ inline_data: { mime_type: mime, data: b64 } }, { text: PROMPT }] }],
      generationConfig: { responseMimeType: 'application/json' },
    });
    const parts = r.candidates?.[0]?.content?.parts ?? [];
    const u = r.usageMetadata ?? {};
    return { text: parts.map((p) => p.text ?? '').join('\n'), inTok: u.promptTokenCount ?? 0, outTok: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
  },
  async openai(model, b64, mime) {
    const r = await post('https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, {
      model, response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } }] }],
    });
    return { text: r.choices?.[0]?.message?.content ?? '', inTok: r.usage?.prompt_tokens ?? 0, outTok: r.usage?.completion_tokens ?? 0 };
  },
};
const KEY_ENV = { anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY' };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// ---------- main ----------
async function main() {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) {
    console.error('Usage: node bakeoff.mjs <folder-of-card-photos>');
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(path.join(here, 'models.json'), 'utf8')).models;
  const active = cfg.filter((m) => {
    const ok = !!process.env[KEY_ENV[m.provider]];
    if (!ok) console.log(`Skipping ${m.id}: ${KEY_ENV[m.provider]} not set`);
    return ok;
  });
  if (!active.length) { console.error('No API keys set. See the top of bakeoff.mjs.'); process.exit(1); }

  const images = fs.readdirSync(dir).filter((f) => MIME[path.extname(f).toLowerCase()]).sort();
  if (!images.length) { console.error('No .jpg/.png/.webp photos found in that folder.'); process.exit(1); }

  const results = [];
  for (const file of images) {
    const full = path.join(dir, file);
    const size = fs.statSync(full).size;
    if (size > MAX_BYTES) { console.log(`Skipping ${file}: ${(size / 1e6).toFixed(1)} MB is too big. Shrink the photo to under 3.5 MB first.`); continue; }
    const b64 = fs.readFileSync(full).toString('base64');
    const mime = MIME[path.extname(file).toLowerCase()];
    const truthFile = full.replace(/\.[^.]+$/, '.txt');
    const truth = fs.existsSync(truthFile) ? fs.readFileSync(truthFile, 'utf8') : null;
    for (const m of active) {
      process.stdout.write(`${file} × ${m.id} ... `);
      const t0 = Date.now();
      const row = { file, model: m.id, truth: !!truth };
      try {
        const out = await callers[m.provider](m.id, b64, mime);
        const recipe = parseJsonReply(out.text);
        row.text = flatten(recipe);
        row.ms = Date.now() - t0;
        row.cost = (out.inTok * m.inPerM + out.outTok * m.outPerM) / 1e6;
        row.inTok = out.inTok; row.outTok = out.outTok;
        row.acc = truth ? accuracy(truth, row.text) : null;
        console.log(row.acc != null ? `${(row.acc * 100).toFixed(0)}% ` : '', `$${row.cost.toFixed(4)}`, `${(row.ms / 1000).toFixed(1)}s`);
      } catch (e) {
        row.error = String(e.message ?? e);
        console.log('FAILED', row.error);
      }
      results.push(row);
    }
  }
  fs.writeFileSync('results.json', JSON.stringify(results, null, 2));

  // summary table + side-by-side report
  const lines = ['# Handwriting bake-off', '', '| Model | Cards read | Avg accuracy | Avg cost/scan | Avg seconds | Failures |', '|---|---|---|---|---|---|'];
  for (const m of active) {
    const rows = results.filter((r) => r.model === m.id);
    const ok = rows.filter((r) => !r.error);
    const scored = ok.filter((r) => r.acc != null);
    const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const a = avg(scored.map((r) => r.acc)), c = avg(ok.map((r) => r.cost)), s = avg(ok.map((r) => r.ms / 1000));
    lines.push(`| ${m.id} | ${ok.length}/${rows.length} | ${a == null ? 'n/a (add .txt files)' : (a * 100).toFixed(1) + '%'} | ${c == null ? '-' : '$' + c.toFixed(4)} | ${s == null ? '-' : s.toFixed(1)} | ${rows.length - ok.length} |`);
  }
  lines.push('', '## Side by side', '');
  for (const file of images) {
    lines.push(`### ${file}`, '');
    for (const r of results.filter((x) => x.file === file)) {
      lines.push(`**${r.model}**${r.acc != null ? ` — ${(r.acc * 100).toFixed(0)}% accurate` : ''}`, '', r.error ? `_failed: ${r.error}_` : '```\n' + r.text + '\n```', '');
    }
  }
  fs.writeFileSync('report.md', lines.join('\n'));
  console.log('\n' + lines.slice(2, 4 + active.length).join('\n') + '\n\nFull report: report.md  (raw data: results.json)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
