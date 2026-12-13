import type { RecipeDraft } from '@/lib/types';

/** Starter recipes loaded once on first launch. A deleted starter never comes back. Add new ones to the end. */
export const SEED_RECIPES: { id: string; recipe: RecipeDraft }[] = [
  { id: 'seed-servatii-butter-tea-cookies', recipe: {
      "title": "Servatii Butter Tea Cookies",
      "description": "Servatii's butter cookie topped with a thick dollop of its boiled-butter icing.",
      "category": "Desserts",
      "servings": "5-6 dozen cookies",
      "prepTime": "",
      "cookTime": "16-18 min",
      "ingredients": [
          "# Cookie",
          "8 oz (1 cup) unsalted butter, softened",
          "3/4 cup granulated sugar",
          "1/4 tsp salt",
          "1 1/2 tsp pure vanilla extract",
          "1 large egg yolk",
          "2 cups all-purpose flour",
          "# Boiled-Butter Icing (makes about 4 cups)",
          "1 cup milk",
          "6 tbsp flour",
          "1/2 cup vegetable shortening",
          "1/2 cup unsalted butter, softened",
          "1 cup powdered sugar",
          "1 tsp pure vanilla extract"
      ],
      "steps": [
          "# Cookie",
          "Beat the butter, sugar, salt and vanilla until smooth.",
          "Mix in the egg yolk, scraping the bowl at least once.",
          "Add the flour and mix briefly, just until combined.",
      "Shape the cookies one of two ways. For the bakery look, pipe half-dollar-size swirls with a star tip, 1/2\" apart.",
      "Or roll the dough into a log the width of a half-dollar, wrap it, chill at least 2 hours, and slice 1/8\" thick.",
          "Bake at 325°F on parchment for 16–18 min, until the edges are golden. Cool completely.",
          "# Boiled-Butter Icing",
          "Whisk the milk and flour in a saucepan. Simmer on low, whisking constantly, until thick like pudding (about 5 min).",
          "Chill until fully cool (about 1 hr), with plastic wrap pressed on the surface. It must be cool or it will melt the butter.",
          "Beat the shortening, butter, powdered sugar and vanilla until creamy.",
          "Add the cooled milk-flour mixture and beat until smooth and fluffy.",
          "Tint with gel color if you like. Pipe a thick dollop in the center of each cookie."
      ],
      "variations": [
        {
          "title": "Chocolate Icing Variation (same texture)",
          "lines": [
            "Full batch: Whisk 1/3 cup Dutch-process cocoa and 2 extra tbsp milk into the milk and flour before simmering, then continue as normal. If it tastes bitter, add 2–3 tbsp more powdered sugar.",
            "Half vanilla, half chocolate: Make two small bases, each with 1/2 cup milk and 3 tbsp flour. The chocolate one also gets 2–3 tbsp cocoa and 1 tbsp extra milk. Split the butter, shortening, sugar and vanilla evenly between them."
          ]
        }
      ],
      "notes": "Source: Servatii's own recipe, shared by owner Gary Gottenbusch in Ohio Magazine (Feb 2014). The icing simmer and cool times were added later; the magazine doesn't give them.\nYield: The magazine says about 2 dozen, but at tea-cookie size (half-dollar swirls) expect 5–6 dozen.\n\nStorage: This icing stays soft, so store the cookies in a single layer somewhere cool.\nUse gel coloring rather than liquid so the icing doesn't thin out.",
      "source": "Servatii's own recipe, shared by owner Gary Gottenbusch, via Ohio Magazine, Feb 2014"
  } },
  { id: 'seed-busken-style-smiley-cookies', recipe: {
      "title": "Busken-Style Smiley Cookies (Copycat)",
      "description": "Soft, crumbly almond sugar cookie under a thick, hard-setting icing with a piped smile.",
      "category": "Desserts",
      "servings": "About 24 three-inch cookies",
      "prepTime": "",
      "cookTime": "9-11 min",
      "ingredients": [
          "# Cookie",
          "1 cup unsalted butter, softened",
          "3/4 cup granulated sugar",
          "1 large egg",
          "1 1/2 tsp almond extract (up to 2 tsp for a stronger Busken flavor)",
          "1 tsp vanilla extract",
          "2 1/2 cups all-purpose flour",
          "1/4 cup cornstarch",
          "1/2 tsp baking powder",
          "1/2 tsp salt",
          "# Icing",
          "4 cups powdered sugar, sifted",
          "1/4 cup light corn syrup",
          "4 tbsp milk (add more by the teaspoon if needed)",
          "1 tsp almond extract",
          "Yellow gel food coloring",
          "2 tbsp unsweetened cocoa powder (for the face)"
      ],
      "steps": [
          "# Cookie",
          "Beat the butter and sugar until light and fluffy. Beat in the egg, almond and vanilla.",
          "Whisk the flour, cornstarch, baking powder and salt together. Mix them in just until the dough comes together.",
          "Divide the dough into 2 flat disks, wrap them, and chill 1 hour.",
          "Roll 1/4\" thick and cut 3\" rounds. Bake at 350°F on parchment for 9–11 min, until set but still pale. Cool completely.",
          "# Icing",
          "Beat the powdered sugar, corn syrup, almond and milk until smooth and thick, like soft toothpaste.",
          "Set aside about 1/2 cup and stir in the cocoa and a splash of milk for the face. Tint the rest yellow.",
          "Spread a thick layer of yellow icing almost to the edge of each cookie. Let it crust for about 30 min.",
          "Pipe eyes and a smile with the chocolate icing. Leave the cookies uncovered overnight so the icing sets hard. After that, they can be stacked."
      ],
      "notes": "Source: Busken hasn't published its recipe. This is a copycat based on how fans describe the cookie: an almond-flavored cross between sugar cookie and shortbread, with thick, hard icing.\nYield: about 24 three-inch cookies\n\nAlmond is what gives these the Busken flavor, so if your first batch tastes too plain, bump the cookie almond extract to 2 tsp. Bake them pale, not golden, to keep the soft, crumbly texture. Once the icing has set hard, you can stack them.\n\nTip: A 5 lb bag of flour holds about 18–19 cups if you spoon and level it, or about 16 cups if you scoop. This recipe uses 2 1/2 cups per batch, so one bag covers about 7 batches.",
      "source": "Copycat of Busken Bakery's smiley cookie (Cincinnati), based on how fans describe it"
  } },
];
