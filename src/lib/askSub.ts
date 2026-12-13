import { callClaude } from './claude';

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
  const r = await callClaude({ apiKey, model: SUB_MODEL, content: subPrompt(q), maxTokens: 4000, effort: 'low', what: 'The question' }, fetchFn);
  if (r.stopReason === 'refusal') throw new Error("Claude couldn't answer that one. Try rewording it.");
  const text = r.text.trim();
  if (r.stopReason === 'max_tokens' && !text) throw new Error('The answer ran too long. Try again.');
  if (!text) throw new Error('No answer came back. Try again.');
  return text;
}
