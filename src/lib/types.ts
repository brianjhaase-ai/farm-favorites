import { z } from 'zod';

/** One recipe card. Ingredients and steps are plain lines; a line starting with "# " is a section heading. */
export const RecipeSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().default(''),
  category: z.string().default(''),
  /** Collections the cook files it under, like Holiday or Weeknight. */
  tags: z.array(z.string()).default([]),
  servings: z.string().default(''),
  prepTime: z.string().default(''),
  cookTime: z.string().default(''),
  ingredients: z.array(z.string()).default([]),
  steps: z.array(z.string()).default([]),
  /** Alternate versions of the recipe, e.g. "Chocolate icing". Each has a title and lines. */
  variations: z.array(z.object({ title: z.string(), lines: z.array(z.string()).default([]) })).default([]),
  notes: z.string().default(''),
  source: z.string().default(''),
  /** File names (not paths) of the original photos, kept in the app's documents folder. */
  photos: z.array(z.string()).default([]),
  favorite: z.boolean().default(false),
  /** Who posted it. Empty on older recipes and the starter recipes. */
  authorId: z.string().default(''),
  authorName: z.string().default(''),
  /** Kept off the family packs when true. */
  private: z.boolean().default(false),
  /** Family members the poster lets edit this recipe: member ids, or "*" for everyone. */
  editors: z.array(z.string()).default([]),
  /** When the poster last changed who owns/may edit/can see this recipe. The newest setting wins, whoever edited the text. */
  permsAt: z.number().default(0),
  /** Id of the family recipe this is a personal copy of. */
  copiedFrom: z.string().default(''),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Recipe = z.infer<typeof RecipeSchema>;

/** What a scan or paste produces before it becomes a saved card. */
export type Variation = Recipe['variations'][number];
export type RecipeDraft = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt' | 'favorite' | 'photos' | 'variations' | 'tags' | 'authorId' | 'authorName' | 'private' | 'copiedFrom' | 'editors' | 'permsAt'> & { photos?: string[]; variations?: Variation[]; tags?: string[]; authorId?: string; authorName?: string; private?: boolean; copiedFrom?: string; editors?: string[]; permsAt?: number };

export const CATEGORIES = ['Breakfast', 'Mains', 'Sides', 'Soups', 'Salads', 'Breads', 'Desserts', 'Canning', 'Drinks', 'Other'];

export function emptyDraft(): RecipeDraft {
  return { title: '', description: '', category: '', servings: '', prepTime: '', cookTime: '', ingredients: [], steps: [], notes: '', source: '' };
}
