import type { Recipe, RecipeDraft } from './types';

type Card = Pick<Recipe, 'title' | 'description' | 'category' | 'servings' | 'prepTime' | 'cookTime' | 'ingredients' | 'steps' | 'notes' | 'source'> & { variations?: Recipe['variations'] };

const FRACS: Record<string, string> = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
/** Show typed fractions the way a recipe card does: "1 1/2 cups" becomes "1½ cups". */
export function prettyFractions(line: string): string {
  return line.replace(/(^|[^\d/])(?:(\d+)\s+)?(\d\/\d)(?![\d/])/g, (m, pre: string, whole: string | undefined, frac: string) => {
    const f = FRACS[frac];
    return f ? `${pre}${whole ?? ''}${f}` : m;
  });
}

/** Split "Full batch: whisk the cocoa..." into a bold label and the rest, when a short label leads the line. */
export function splitLabel(line: string): { label: string; rest: string } | null {
  const m = line.match(/^([^:]{2,32}):\s+(.+)$/);
  return m ? { label: m[1], rest: m[2] } : null;
}

export const isHeading = (line: string) => line.startsWith('# ');
export const headingText = (line: string) => line.slice(2).trim();

/** Split a multi-line text box into clean lines. */
export function toLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

/** Remove list bullets/numbers someone may have typed or a scan produced. */
export function stripMarker(line: string): string {
  return line.replace(/^\s*(?:[-*•▪◦]|\d+[.)])\s+/, '').trim();
}

/** The words that travel with a shared picture or PDF. */
export function shareCaption(title: string): string {
  const t = title.trim();
  return t ? `Here's the recipe for ${t}, from our family recipe box. Enjoy! ♥` : "Here's a recipe from our family recipe box. Enjoy! ♥";
}

/** Plain text for texting or email. Readable on any phone, no formatting needed. */
export function recipeToText(r: Card): string {
  const out: string[] = [shareCaption(r.title), '', r.title.toUpperCase()];
  if (r.description) out.push(r.description);
  const meta = [
    r.category && r.category,
    r.servings && `Serves ${r.servings}`,
    r.prepTime && `Prep ${r.prepTime}`,
    r.cookTime && `Cook ${r.cookTime}`,
  ].filter(Boolean);
  if (meta.length) out.push(meta.join(' | '));
  if (r.ingredients.length) {
    out.push('', 'INGREDIENTS');
    for (const l of r.ingredients) out.push(isHeading(l) ? `\n${headingText(l)}:` : `- ${prettyFractions(l)}`);
  }
  if (r.steps.length) {
    out.push('', 'DIRECTIONS');
    let n = 0;
    for (const l of r.steps) {
      if (isHeading(l)) out.push(`\n${headingText(l)}:`);
      else out.push(`${++n}. ${prettyFractions(l)}`);
    }
  }
  for (const v of r.variations ?? []) {
    out.push('', v.title.toUpperCase());
    for (const l of v.lines) out.push(`- ${prettyFractions(l)}`);
  }
  if (r.notes) out.push('', 'NOTES', r.notes);
  if (r.source) out.push('', `From: ${r.source}`);
  out.push('', 'Shared from Family Favorites');
  return out.join('\n');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A single-recipe card as HTML, used to render the PDF. Print-safe: black on white, big type. */
export function recipeToHtml(r: Card, handwritingDataUri?: string): string {
  const meta = [
    r.category && ['Category', r.category],
    r.servings && ['Serves', r.servings],
    r.prepTime && ['Prep', r.prepTime],
    r.cookTime && ['Cook', r.cookTime],
  ].filter(Boolean) as string[][];
  let n = 0;
  const ingredients = r.ingredients
    .map((l) => (isHeading(l) ? `</ul><h3>${esc(headingText(l))}</h3><ul>` : `<li>${esc(prettyFractions(l))}</li>`))
    .join('');
  const steps = r.steps
    .map((l) => (isHeading(l) ? `</ol><h3>${esc(headingText(l))}</h3><ol start="${n + 1}">` : (n++, `<li>${esc(prettyFractions(l))}</li>`)))
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.title)}</title>
<style>
  @page { margin: 0.6in; }
  body { font-family: Georgia, 'Times New Roman', serif; color: #1a1a1a; margin: 0; padding: 0; font-size: 14pt; line-height: 1.45; }
  .card { border: 3px solid #a63d2f; border-radius: 10px; padding: 0 0 22px; overflow: hidden; }
  .check { height: 16px; background: repeating-linear-gradient(90deg, #a63d2f 0 12px, #e3b2a8 12px 24px); margin-bottom: 18px; }
  .inner { padding: 0 26px; }
  .brand { font: 700 9pt Helvetica, Arial, sans-serif; letter-spacing: 2px; color: #8a5a3c; text-transform: uppercase; }
  h1 { font-size: 28pt; margin: 4px 0 6px; color: #a63d2f; line-height: 1.1; }
  .desc { font-style: italic; color: #444; margin: 0 0 10px; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px 22px; border-top: 2px solid #e6cfb6; border-bottom: 2px solid #e6cfb6; padding: 8px 0; margin: 10px 0 14px; font-family: Helvetica, Arial, sans-serif; font-size: 11pt; }
  .meta b { color: #a63d2f; }
  h2 { font: 700 11pt Helvetica, Arial, sans-serif; letter-spacing: 2px; text-transform: uppercase; color: #a63d2f; margin: 16px 0 6px; }
  h3 { font: 700 12pt Helvetica, Arial, sans-serif; margin: 10px 0 2px; }
  ul { margin: 0; padding-left: 22px; } ol { margin: 0; padding-left: 26px; }
  li { margin: 3px 0; } ol li { margin: 7px 0; }
  .notes { background: #f6e7d8; border-left: 4px solid #e6cfb6; padding: 8px 12px; white-space: pre-wrap; }
  .hw { margin-top: 18px; page-break-inside: avoid; } .hw img { width: 100%; border: 1px solid #e6cfb6; border-radius: 6px; }
  .foot { margin-top: 16px; font: 9pt Helvetica, Arial, sans-serif; color: #777; }
</style></head><body><div class="card"><div class="check"></div><div class="inner">
<div class="brand">&#9829; Family Favorite</div>
<h1>${esc(r.title || 'Untitled recipe')}</h1>
${r.description ? `<p class="desc">${esc(r.description)}</p>` : ''}
${meta.length ? `<div class="meta">${meta.map(([k, v]) => `<span><b>${k}:</b> ${esc(v)}</span>`).join('')}</div>` : ''}
${r.ingredients.length ? `<h2>Ingredients</h2><ul>${ingredients}</ul>` : ''}
${r.steps.length ? `<h2>Directions</h2><ol>${steps}</ol>` : ''}
${(r.variations ?? []).map((v) => `<h2>${esc(v.title)}</h2><ul>${v.lines.map((l) => `<li>${esc(prettyFractions(l))}</li>`).join('')}</ul>`).join('')}
${r.notes ? `<h2>Notes</h2><div class="notes">${esc(r.notes)}</div>` : ''}
${r.source ? `<div class="foot">From: ${esc(r.source)}</div>` : ''}
${handwritingDataUri ? `<div class="hw"><h2>Original handwriting</h2><img src="${handwritingDataUri}" alt="The original handwritten recipe"></div>` : ''}
</div></div></body></html>`.replace(/<ul><\/ul>|<ol[^>]*><\/ol>/g, '');
}

export function fileSafeName(title: string): string {
  return (title.trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'recipe');
}

/**
 * Best-effort split of pasted or dictated recipe text, used when there's no AI key.
 * Looks for "Ingredients" and "Directions/Instructions/Method" headings; the first line is the title.
 */
export function parseRecipeText(raw: string): RecipeDraft {
  const lines = toLines(raw);
  const draft: RecipeDraft = { title: '', description: '', category: '', servings: '', prepTime: '', cookTime: '', ingredients: [], steps: [], notes: '', source: '' };
  let mode: 'top' | 'ing' | 'steps' | 'notes' | 'var' = 'top';
  const variations: { title: string; lines: string[] }[] = [];
  const desc: string[] = [];
  for (const line of lines) {
    const key = line.replace(/[:\s]+$/, '').toLowerCase();
    if (key === 'ingredients') { mode = 'ing'; continue; }
    if (['directions', 'instructions', 'method', 'steps', 'preparation'].includes(key)) { mode = 'steps'; continue; }
    if (key === 'notes' || key === 'tips') { mode = 'notes'; continue; }
    if (/^variations?$/.test(key)) { mode = 'var'; continue; }
    const serves = line.match(/^(?:serves|servings|yield|makes)\s*:?\s*(.+)$/i);
    if (serves && mode === 'top') { draft.servings = serves[1]; continue; }
    const prep = line.match(/^prep(?:\s*time)?\s*:?\s*(.+)$/i);
    if (prep && mode === 'top') { draft.prepTime = prep[1]; continue; }
    const cook = line.match(/^(?:cook|bake)(?:\s*time)?\s*:?\s*(.+)$/i);
    if (cook && mode === 'top') { draft.cookTime = cook[1]; continue; }
    if (mode === 'top') {
      if (!draft.title) draft.title = line;
      else desc.push(line);
    } else if (mode === 'ing') draft.ingredients.push(stripMarker(line));
    else if (mode === 'steps') draft.steps.push(stripMarker(line));
    else if (mode === 'var') {
      if (/^\s*[-*•▪◦]\s+/.test(line)) {
        if (variations.length === 0) variations.push({ title: 'Variation', lines: [] });
        variations[variations.length - 1].lines.push(stripMarker(line));
      } else variations.push({ title: line.replace(/[:\s]+$/, ''), lines: [] });
    } else draft.notes += (draft.notes ? '\n' : '') + line;
  }
  draft.description = desc.join(' ');
  draft.variations = variations;
  return draft;
}
