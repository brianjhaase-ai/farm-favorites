import { z } from 'zod';
import { stripMarker } from './format';
import type { RecipeDraft } from './types';

export const SCAN_MODEL = 'claude-sonnet-5-5';

const PROMPT = `You are reading a photo of a recipe (handwritten, typed, or printed, such as a recipe card, notebook page or cookbook page).
Transcribe it faithfully into JSON. Do not invent amounts or steps. If a word is unreadable, write [unclear].
Fix plain spelling mistakes in ordinary words (e.g. "eggz" -> "eggs", "flowr" -> "flour"), but keep abbreviations, measurements and names exactly as written (T, t, c., tsp, brn, evoo, AP, family names).
Return ONLY one JSON object with these keys:
{"title": string, "description": string, "category": string, "servings": string, "prepTime": string, "cookTime": string,
 "ingredients": string[], "steps": string[], "variations": [{"title": string, "lines": string[]}], "notes": string, "source": string}
Rules: one ingredient per array item with its amount (e.g. "2 cups flour"). One step per array item, without numbering.
If the recipe has sections (e.g. "Crust", "Filling"), add an item starting with "# " before that section's lines, like "# Crust".
variations are alternate versions written on the card (e.g. "Chocolate icing"): one object per variation with a short title and one line per option; use [] if none.
category is one of: Breakfast, Mains, Sides, Soups, Salads, Breads, Desserts, Canning, Drinks, Other.
source is who the recipe is from if written on the card (e.g. "Grandma Ruth"), otherwise "". Use "" for anything not present.`;

const ScanSchema = z.object({
  title: z.string().default(''),
  description: z.string().default(''),
  category: z.string().default(''),
  servings: z.coerce.string().default(''),
  prepTime: z.string().default(''),
  cookTime: z.string().default(''),
  ingredients: z.array(z.string()).default([]),
  steps: z.array(z.string()).default([]),
  variations: z.array(z.object({ title: z.string(), lines: z.array(z.string()).default([]) })).default([]),
  notes: z.string().default(''),
  source: z.string().default(''),
});

/** Pull the JSON object out of a model reply (it may arrive wrapped in a code fence or sentences). */
export function parseScanReply(text: string): RecipeDraft {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error("Couldn't find a recipe in the reply. Try a clearer photo.");
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("The recipe came back garbled. Try again or use a clearer photo.");
  }
  const d = ScanSchema.parse(raw);
  const clean = (l: string[], keepHeadings: boolean) =>
    l.map((x) => (keepHeadings && x.startsWith('# ') ? x.trim() : stripMarker(x))).filter(Boolean);
  return { ...d, ingredients: clean(d.ingredients, true), steps: clean(d.steps, true), variations: d.variations.map((v) => ({ title: v.title, lines: clean(v.lines, false) })).filter((v) => v.title || v.lines.length) };
}

type Source = { kind: 'image'; base64: string; mediaType: string } | { kind: 'text'; text: string };

/** Ask Claude to read the recipe. Key goes only to api.anthropic.com. */
export async function readRecipe(apiKey: string, src: Source, fetchFn: typeof fetch = fetch): Promise<RecipeDraft> {
  const content =
    src.kind === 'image'
      ? [
          { type: 'image', source: { type: 'base64', media_type: src.mediaType, data: src.base64 } },
          { type: 'text', text: PROMPT },
        ]
      : [{ type: 'text', text: `${PROMPT}\n\nRecipe text:\n${src.text}` }];
  const res = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: SCAN_MODEL, max_tokens: 8000, messages: [{ role: 'user', content }] }),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Your Anthropic key was rejected. Check it in Settings.');
    if (res.status === 429) throw new Error('Too many requests right now. Wait a minute and try again.');
    throw new Error(`Scan failed (${res.status}).`);
  }
  const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (body.stop_reason === 'max_tokens') throw new Error('That recipe was too long to read in one go. Try a closer photo of part of it.');
  if (body.stop_reason === 'refusal') throw new Error("The photo couldn't be read. Try a clearer picture of the recipe.");
  const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');
  return parseScanReply(text);
}
