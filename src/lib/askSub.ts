export const SUB_MODEL = 'claude-sonnet-5-5';

export type SubQuestion = { ingredient: string; recipeTitle: string; otherIngredients: string[]; wish: string };

export function subPrompt(q: SubQuestion): string {
  return `You are a careful home-cooking helper. A cook wants a substitute for one ingredient in a recipe.
Recipe: ${q.recipeTitle || 'a family recipe'}
Ingredient line from the card: ${q.ingredient}
Other ingredients: ${q.otherIngredients.slice(0, 40).join('; ') || 'not listed'}
What the cook wants: ${q.wish.trim() || 'a good substitute, or the best way to make it without this ingredient'}

Reply in plain text, no markdown headings, under 140 words. Give up to 3 substitutes as short lines starting with "- ", each with an exact amount matched to the amount on the card, and say if it changes the texture, taste, baking time or temperature. If the cook mentions an allergy or diet, only suggest safe choices and say so. If there is no good substitute, say that plainly instead of guessing. Do not invent facts about the recipe.`;
}

/** Ask Claude for substitutes. The key goes only to api.anthropic.com. */
export async function askSubstitute(apiKey: string, q: SubQuestion, fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: SUB_MODEL, max_tokens: 4000, messages: [{ role: 'user', content: subPrompt(q) }] }),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Your Anthropic key was rejected. Check it in Settings.');
    if (res.status === 429) throw new Error('Too many requests right now. Wait a minute and try again.');
    throw new Error(`The question failed (${res.status}).`);
  }
  const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (body.stop_reason === 'refusal') throw new Error("Claude couldn't answer that one. Try rewording it.");
  const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n').trim();
  if (body.stop_reason === 'max_tokens' && !text) throw new Error('The answer ran too long. Try again.');
  if (!text) throw new Error('No answer came back. Try again.');
  return text;
}
