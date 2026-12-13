# Family Favorites: theming options (for outside review)

*Written so it can be read without seeing the code. A picture of all seven palettes on the same screen is in `palettes.png` next to this file; please look at it with this document.*

## 1. What the app is, and who it is for

Family Favorites is a recipe-box app for one extended family (about 5 to 15 people). It is on Android now, and a web version (an installable web page for iPhones) is being built. People use it in the kitchen, often with flour on their hands, a phone propped on the counter, and at arm's length. Many users are older relatives. The app can: store recipe cards, scan a handwritten card from a photo, scale a recipe, suggest ingredient substitutes, run kitchen timers in a step-by-step "cook mode", and share recipes with family. Each recipe shows who posted it ("Posted by Sue").

The look so far was chosen by an AI assistant to feel like a family farmhouse kitchen: barn red, cream paper, and a red gingham (picnic-cloth check) strip along the top of screens and cards. The name was just changed from "Farm Favorites" to "Family Favorites", so the **farm** theme is no longer a given. That is why this review is being asked for.

## 2. The current theme, exactly

| Item | Value |
|---|---|
| Page background | `#fbf4e6` (cream) |
| Card / input fill | `#fffdf8` |
| Main text | `#3b2a20` (dark brown) |
| Secondary text | `#6a5a4e` |
| Accent (buttons, titles, links, hearts) | `#a63d2f` (barn red); darker `#8a3125` |
| Soft fill (notes, chips) | `#f6e7d8`, border tan `#e6cfb6`, label brown `#8a5a3c` |
| Control borders | `#9c8671` |
| Gingham strip | red `#a63d2f`, pink `#e3b2a8`, white `#fffdf8`, 8-pixel squares |
| Headings font | Cormorant Garamond (bold serif) 24 to 34 px |
| Body font | Inter, body 18 px, small 16 px, small caps label 14 px |
| Shape | rounded: cards 16 px radius, buttons and chips fully rounded pills |
| Tap size | buttons 50 px tall, chips 48 px |
| Light/dark | light only |

**Where the colors live in the code** (this matters for what is easy): one file defines about 12 named colors, and they are used by name in about 14 files (roughly 120 uses). They are fixed constants, not a switchable theme. A few colors are written directly (the gingham, the share sheet's dim backdrop, the web page header). Fonts load at start-up. A few colors are fixed into the installed app itself (Android splash screen background, adaptive icon background, the browser tab color on the web) and need a rebuild to change.

## 3. Hard requirements we hold ourselves to

1. Body text contrast at least 4.5:1 (WCAG AA), large text 3:1; control borders at least 3:1 against the page so inputs and chips are visible.
2. No information carried by color alone (the "Posted by" name is text, never only a color).
3. Body text at least 18 px and it must respect the phone's large-text setting; tap targets at least 48 px.
4. The same look on Android, iPhone web and desktop browsers.
5. Cheap to maintain: one person (not a designer) and an AI assistant keep it going. No licensed fonts or paid assets. Fonts must be free for commercial use (Google Fonts, SIL Open Font License).
6. Android needs a separate font file per weight, so each extra font weight is a bundled file (about 300 KB each).

## 4. Options

### 4a. Color palettes (rendered in `palettes.png`)

| Palette | Mood | Page | Card | Text | Secondary text | Accent | Button text | Soft fill | Border | Gingham |
|---|---|---|---|---|---|---|---|---|---|---|
| 1. Barn Red (current) | Warm, classic picnic-blanket | `#fbf4e6` | `#fffdf8` | `#3b2a20` | `#6a5a4e` | `#a63d2f` | `#ffffff` | `#f6e7d8` | `#9c8671` | `#a63d2f` / `#e3b2a8` |
| 2. Sage Garden | Calm green, herb-garden kitchen | `#f4f1e4` | `#fdfcf6` | `#26301f` | `#55604a` | `#3f6b3a` | `#ffffff` | `#e3ead3` | `#7d8f71` | `#3f6b3a` / `#b9cfa8` |
| 3. Delft Blue | Blue-and-white china, cool and crisp | `#f4f7fa` | `#ffffff` | `#1f2a37` | `#4d5b6b` | `#2d5a8c` | `#ffffff` | `#e1eaf4` | `#798ea6` | `#2d5a8c` / `#b5c9e0` |
| 4. Sunflower | Bright and cheerful, golden accents | `#fff8e1` | `#fffdf4` | `#3a2f12` | `#665528` | `#8a5a00` | `#ffffff` | `#fbeab8` | `#a9893b` | `#d99a00` / `#f3d27a` |
| 5. Autumn Harvest | Pumpkin and cinnamon, holiday-friendly | `#f8efe2` | `#fffaf1` | `#3a2418` | `#6b4f3f` | `#b34a12` | `#ffffff` | `#f3dcc0` | `#a37e5e` | `#b34a12` / `#e8b98f` |
| 6. Evening Kitchen (dark) | Dark mode for night cooking | `#1f1a17` | `#2a2420` | `#f3e9dc` | `#c0b2a2` | `#f08a6d` | `#1f1a17` | `#3a302a` | `#8a7a6c` | `#f08a6d` / `#5a3f36` |
| 7. Large Print / High Contrast | For tired or older eyes, maximum legibility | `#ffffff` | `#ffffff` | `#000000` | `#333333` | `#8a1c10` | `#ffffff` | `#eeeeee` | `#000000` | `#8a1c10` / `#d9d9d9` |

Contrast ratios, computed with the WCAG formula (target: text 4.5 or more, border 3 or more):

| Palette | Text on page | Secondary text on page | Secondary text on soft fill | Accent on page | Button text on accent | Border on page |
|---|---|---|---|---|---|---|
| 1. Barn Red (current) | 12.5 | 6.0 | 5.4 | 5.8 | 6.3 | 3.2 |
| 2. Sage Garden | 12.2 | 5.9 | 5.4 | 5.5 | 6.2 | 3.1 |
| 3. Delft Blue | 13.5 | 6.5 | 5.7 | 6.6 | 7.1 | 3.1 |
| 4. Sunflower | 12.4 | 6.8 | 6.1 | 5.6 | 5.9 | 3.1 |
| 5. Autumn Harvest | 12.8 | 6.5 | 5.6 | 4.7 | 5.4 | 3.2 |
| 6. Evening Kitchen (dark) | 14.4 | 8.3 | 6.2 | 7.0 | 7.0 | 4.2 |
| 7. Large Print / High Contrast | 21.0 | 12.6 | 10.9 | 9.3 | 9.3 | 21.0 |

All seven pass for text. Notes:
- Palette 5 (Autumn) has the thinnest margin for the accent on the page (4.7:1).
- In palette 4 (Sunflower) the true bright yellow (about `#d99a00`) fails as text, so it is used only for decoration, and the readable accent is a dark gold. A "yellow" theme is mostly a mood, not a text color.
- In the dark palette the button text is dark on a light coral button (the opposite of the others).
- Earlier the app's control borders were `#b89f86`, which is only 2.3:1 on the cream page. This was found while preparing this document and fixed to `#9c8671` (3.2:1).

### 4b. Light, dark and large-print modes
- **Dark mode** (palette 6): useful at night in a kitchen; needs every screen checked, and the photo of handwriting stays bright. Medium effort once colors are switchable.
- **Large print / high contrast** (palette 7): black on white, 21:1, thick black borders, plus a separate **text size** slider (100%, 115%, 130%, 150%). I would offer this one regardless of which look is chosen, because many relatives are older.
- Whether the app follows the phone's dark-mode setting automatically, or only a manual switch.

### 4c. Fonts (all free, open license)
| Pairing | Feel | Notes |
|---|---|---|
| **Cormorant Garamond + Inter** (current) | elegant cookbook | Cormorant is thin at small sizes; fine for titles only |
| Fraunces + Inter | warm, soft "old-style" serif | very readable, friendlier than Cormorant |
| Lora or Merriweather + Inter | sturdy book serif | highest legibility for older readers |
| Playfair Display + Inter | high-fashion magazine | less homey |
| Nunito (headings) + Nunito | rounded, friendly, casual | looks younger, less "heirloom" |
| **Atkinson Hyperlegible** (body) | designed for low vision | would suit the large-print option |
| A handwriting accent font (Caveat, Homemade Apple) | "from Grandma's card" | decoration only (a signature line, "Posted by"), never body text |

### 4d. Decoration and brand
- The gingham strip could become per-theme (colors above), or switch pattern: gingham, thin stripes, polka dots, a scalloped edge, or none. It is 8 px squares today and about 480 small views on the home screen, so a lighter way to draw it (a background image) is planned either way.
- **Wordmark and icon for the new name.** Candidates: heart-in-a-house, a recipe-card with a heart, a wooden spoon and heart, a family tree whose leaves are spoons, a simple monogram. Needs a 1024 px app icon plus an adaptive version (the icon sits inside a circle on many Android phones).
- Tagline: "Our family's recipe box" now. Alternatives: "Recipes worth passing down", "Made with love, passed around", "Every family's best recipes".
- Seasonal accents (Christmas, autumn, spring) as an automatic or one-tap seasonal gingham color.

### 4e. Who chooses the theme?
- **Per phone** (simplest): each person picks their own look in Settings.
- **Per family** (once a shared family space exists): one look for everyone, set by the person who started the family.
- **A color per family member:** a small colored dot or ring next to each "Posted by" name, so recipes from Grandma, Mom and a sister are recognizable at a glance (name stays as text for accessibility). Needs about 8 distinguishable, color-blind-safe colors.

## 5. How it would be built (effort)

1. **Switchable colors** (the foundation, a day of work): replace the fixed color constants with a theme object chosen by a setting, read through one `useTheme()` call in each of the roughly 14 files. All styles that use colors move inside the component or a small style-factory function. Android splash and icon colors stay fixed (a one-time color for those).
2. **Theme picker** in Settings with a live preview (a few hours once step 1 exists), saved on the phone and (for the web) in browser storage.
3. **Dark mode** and **large print** are then just two more entries in the same table, plus the text-size multiplier applied in the one shared text component.
4. **Fonts**: swapping the pair is a one-file change plus the font packages. Per-theme fonts are possible but multiply bundle size.
5. **Icon and splash** need a design (I can generate vector art, but a person should choose).

Without step 1, the only cheap option is to pick **one** palette and change the constants.

## 6. My recommendation (for you to challenge)

- Keep **warm, cream and one strong accent** as the base, because it reads as "family kitchen" without saying "farm".
- Default: palette **1 (Barn Red)** or **5 (Autumn Harvest)**; offer **2 (Sage), 3 (Delft Blue)** as choices.
- Ship **Large Print** and **Evening Kitchen (dark)** as built-in options.
- Move the fonts to **Fraunces or Lora for headings** and keep Inter for body.
- Color dots for who-posted-it, with name always shown.
- Retire "farm" imagery (gingham stays as a pattern but not the whole identity) unless the owner wants it.

## 7. Questions for the reviewer

1. For a multigenerational family recipe app, which of the seven palettes would you choose as default, and which would you drop? Is there an obvious missing mood (for example a warm neutral with a teal accent)?
2. Is gingham still right for a name that is now "Family Favorites"? What would you replace it with, if anything?
3. Fonts: is Cormorant too delicate for the older users even at 24 to 34 px? Which pairing do you recommend, and what weight and size for recipe steps in cook mode (read at arm's length)?
4. Are there accessibility rules we missed (focus states, reduced motion, color-blind-safe author colors, dark-mode handling of photos)?
5. Should theme be a per-person setting, or one theme per family? What do similar family and shared-list apps do?
6. Please sanity-check the contrast numbers (WCAG relative luminance) for two or three of the palettes.
7. Suggest 5 other app names or taglines in the same spirit, in case "Family Favorites" is already taken in an app store.
8. What would you change about the sample screen in `palettes.png` (layout, chips, button shapes)?

## 8. Other constraints to mention to anyone redesigning
- The icon and splash must work as a flat color on both light and dark phones.
- Printing a recipe (PDF) uses its own simple black-on-white layout, separate from the theme.
- The "shared as a picture" card image uses the theme's card style; a recipe sent to someone who has a different theme still looks like the sender's.
