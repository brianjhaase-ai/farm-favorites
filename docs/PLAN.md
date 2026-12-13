# Farm Favorites: plan (draft 1, for review)

Working name: **Farm Favorites** (placeholder). Personal recipe box for one family; Haasewald-branded.

## 1. Goals (from the owner)
1. Store all recipes as standard, easy-to-read **recipe cards**.
2. **Photo of a handwritten recipe** (or phone-assisted text entry) fills in a card.
3. **Share cards by text message** in a format any phone can open (PDF; plain text as backup).
4. Haasewald branding, as in the Haasewald app and the soap labels.

Non-goals for v1: accounts, cloud sync, meal planning, shopping lists, public sharing site, iOS App Store release.

## 2. Branding (source: github.com/brianjhaase-ai/haasewald, style.css + icons)
- Palette (full set incl. card `#FFFFFF`, accent blue `#1A73E8`): brand green `#2F5D3A`, dark bar green `#24402B`, gold `#8A6A00`, soft gold `#FFE08A`, paper `#FBFAF6`, ink `#1B1C18`, ink-soft `#55594F`, line `#D6D6CB`, danger `#C62828`. Dark mode variant exists in that repo (paper `#12140F`, card `#1E211B`, ink `#E6E6DC`).
- Type: serif, bold, letter-spaced (~.12em) for titles and the wordmark (Haasewald uses Georgia); system sans for body. Android has no Georgia, so the app bundles one serif font (a Georgia-like Google font) for consistency; the PDF uses Georgia with a serif fallback.
- Logo: black-and-white leaping hare in a circle with the HAASEWALD banner (`icons/icon-512.png`, copied to `assets/brand/`). Used as app icon source and on the PDF card header.
- Correction: my first scaffold used the navy/gold of the *Family Feature movies app*. It will be replaced with the green/paper palette above. Soap-label branding is not in the `haasewald` repo; to be confirmed (see open questions).

## 3. Platform and stack
Expo SDK 58 / React Native 0.88, Expo Router, TypeScript strict, `expo-sqlite`, `expo-secure-store`, `expo-image-picker`, `expo-print`, `expo-sharing`, `zod`. Same stack as the family's movies app so tooling and APK CI are reusable. Android-first (matches the family's other apps); iOS works from the same code but is unbuilt.

## 4. Data model
`Recipe`: id, title, description, category, servings, prepTime, cookTime, ingredients[] (lines, `# ` prefix = section heading), steps[], notes, source ("Grandma Ruth"), favorite, createdAt, updatedAt, **photoUri?** (original scan kept in app storage so the handwriting is preserved).
Stored as JSON rows in SQLite (id, json, updated_at). Validated with zod on read; invalid rows skipped, never crash.
Export/import: one JSON backup file via share sheet / document picker (v1.1).

## 5. Screens
1. **Recipe box** (home): search by title/ingredient, category chips, favorites filter, "Scan or paste" and "Type" buttons.
2. **Recipe card** (view): paper-style card, large readable type, keep-screen-awake option while cooking, Share (PDF / text), Print, Favorite, Edit, Delete (confirm).
3. **Edit**: fields + one-line-per-item ingredient/step boxes. Review step after scan highlights `[unclear]` words.
4. **Add**: take photo / choose photo / paste text. Result opens in Edit pre-filled; nothing is saved until the user taps Save.
5. **Settings**: Anthropic key, version, about.

## 6. Handwriting / photo to text
Options considered:
- **Claude vision (chosen)**: best handwriting accuracy, returns structured JSON in one call, no native code. Cost is cents per scan. Needs the owner's API key stored on the phone (SecureStore) and sent only to api.anthropic.com. Model: `claude-sonnet-5-5`.
- On-device ML Kit OCR: offline and free but poor on handwriting and needs a native module plus free-text-to-fields parsing.
- Own backend proxy so the key isn't on the phone: better for sharing the app widely; deferred.
Fallbacks with no key: paste text (also what phone keyboard dictation produces) goes through a local heuristic parser (Ingredients / Directions headings). Manual typing always works.
Safeguards: image downscaled/quality 0.6 before upload; transcription prompt forbids inventing amounts; `[unclear]` marks for review; clear errors for 401/429/offline; user always reviews before saving.

## 7. Sharing
- **PDF** (primary): HTML card rendered by `expo-print` to a single letter-size PDF, shared with `expo-sharing` (attaches in Messages/MMS, email, WhatsApp; opens on any phone).
- **Plain text** (secondary): `Share.share` pastes the recipe into a text message body (works over SMS where attachments fail).
- Print via system dialog.
- PDF is black-on-white, green/gold accents, hare logo header, footer "Shared from Farm Favorites".
- Later: multi-recipe cookbook PDF.

## 8. Architecture
`src/lib` pure logic with unit tests (format, parse, scan reply parsing); IO wrappers separated (`db.ts`, `shareIo.ts`, `secrets.ts`); `src/ui` shared components + theme tokens; `src/app` Expo Router screens. A scan draft is handed to the editor through a small in-memory store, not the URL.

## 9. Testing and quality
Jest logic tests (done for format/parse/scan); screen render tests with jest-expo and mocked data layer; `tsc --noEmit` and `expo lint` must pass; manual device checklist (camera permission, large photo, offline, PDF opens in Messages, long recipe pagination, dark mode).

## 10. Build and release
GitHub Actions: typecheck, lint, tests, then a debug/release APK as an artifact (pattern from the movies repo). Release signing key and EAS require the owner's secrets/accounts; not done in this session. docs.expo.dev and api.expo.dev are blocked in the build sandbox, so `expo install` was replaced with direct npm installs at SDK 58 versions and API usage checked against installed type definitions.

## 11. Milestones
M1 theme + data layer + home/card/edit (manual entry) + text/PDF share.
M2 scan + paste import + settings.
M3 photo retention, backup/export, dark mode, icon/splash from the hare logo.
M4 CI + APK, device checklist.

## 12. Risks
- Handwriting errors, mitigated by review step and `[unclear]`.
- API key on device: user-owned, secure store, spend limit advised.
- Long recipes overflowing one PDF page: CSS print flow handles multi-page; verify.
- Android photo permission/activity-kill on camera launch: use `getPendingResultAsync` on restart.
- Unverified native behaviour (no device here): everything tested only via unit tests/typecheck until an APK is run on a phone.

## 13. Open questions for the owner
1. Android only, or iPhone too?
2. OK to keep the user's own Anthropic key on each phone, or do you want a proxy later?
3. Where are the soap-label colors/fonts (maybe the private `Haasewald--shop` repo)? Should this follow that instead?
4. Final app name and icon (hare logo vs a new recipe-themed mark)?

## 14. Revisions after Opus review (supersedes anything above that conflicts)
**Sharing (biggest change).** The share sheet is not SMS; many Android/iPhone text threads reject PDFs. v1 offers three share options: **image of the card (JPEG, most reliable over text)**, **PDF** (email, print, saving), and **plain text** (pasted into the message). Card layout is phone-width (not full Letter) for the image/PDF; multi-page flow checked for long recipes. We do not promise "opens on any phone"; we test Android to iPhone threads on real devices in M1.
**Scanning.** Resize/compress with `expo-image-manipulator` (cap ~1600 px, fixes HEIC and EXIF rotation, keeps upload small). Use `getPendingResultAsync` from M2 for Android camera restarts. Use tool-use/structured output instead of extracting JSON from text. Model ID is a setting, defaulting to the current Sonnet. Free route documented in-app: Google Lens / keyboard text capture, then paste.
**API key.** v1 keeps the owner's key on the phone (SecureStore) with a privacy note that photos go to Anthropic. Everything except scanning works with no key. A small proxy (e.g. Cloudflare Worker) is the planned path before other family members use it.
**Photos.** Copied to the document directory (not cache), stored as relative paths, deleted with the recipe, allowed several per recipe (front/back), and included in backup. Photo retention ships with scanning (M2), not M3.
**Data.** Add a schema version + migrations; invalid rows are kept and shown as "needs repair", not dropped. Search filters in memory. Undo for delete.
**Backup moves to v1 (M2):** export/import a zip (recipes JSON + photos) via share sheet / document picker.
**Other.** Fraction/unit display (½, ⅓), accessibility at large font scale, offline "try again later" for scans, adaptive icon from the maskable hare (or simplified mark).
**Milestones reordered.** M1: green theme, data layer, home/card/edit, all three shares, **dev APK tested on real phones**. M2: scan + paste + photo retention + backup. M3: polish (dark mode, icon/splash, fractions, a11y). M4: CI + release APK.
**Dependencies.** Replace direct npm pins by running `expo install --fix` and `expo-doctor` when api.expo.dev is reachable (CI can do it). Remove DM Serif Display/Inter from the scaffold; `src/ui/theme.ts` is still navy/gold and is M1 work.
**Needed from owner before M1:** Android only or iPhone too (affects sharing); soap-label branding location; final name/icon.

## 15. Branding update: soap shop site (github.com/brianjhaase-ai/Haasewald--shop, public/css/site.css)
This is the more complete Haasewald brand and is now the primary reference (the GPS app palette above is secondary).
- Colors: forest `#1f3a2e`, forest-2 `#2d4c3c`, sage `#e4eadf`, sage-2 `#cdd8c6`, sage-ink `#5d7360`, cream background `#f8f6f1`, white cards, ink `#1d231f`, muted `#666c64`, line `#e7e2d8`, sale/accent red `#9b3d2a`.
- Type: **Cormorant Garamond** (600) for headings, **Inter** for body; small uppercase eyebrow labels with wide tracking (.16em).
- Shapes: pill buttons (forest fill, ghost outline), 16px rounded white cards with a thin line border, sage circle behind the logo, "✦" bullets in strips.
- Logos (copied to `assets/brand/`): `logo-b-green.png` (badge, green), `logo-b-cream.png` (badge for dark green backgrounds), `logo-h-green.png` (horizontal lockup), plus the black badge from the GPS app.
- Tagline on the shop: "small-batch natural soaps from the rabbit woods." Farm Favorites should feel like the same family: cream paper cards, forest headings, sage accents.
- The "hypoallergenic soap" conversation is not available to me (I cannot read earlier chats) and the repo has no hypoallergenic copy or label spec. If there are label rules (sizes, wording, colors), paste them in.
- Implementation: bundle `@expo-google-fonts/cormorant-garamond` + Inter; theme tokens above replace the navy/gold scaffold. The PDF/image card uses these colors with the badge logo in the header.
