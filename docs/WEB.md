# The web app

The same app, as a web page. It exists mainly so iPhones (and any computer) can use Family Favorites without the App Store.

## What works
Recipes, search, tags, scaling, substitutes, spell check, "Posted by" family packs (download a file / send with the phone's share sheet, add a file someone sent), backup and restore, handwriting scans (with the person's own Anthropic key), photos, cook mode with on-screen timers, PDF/print and plain-text sharing.

## What is different from the Android app
- **Storage** is the browser's (localStorage for recipes, IndexedDB for photos). Safari can clear a website's data after about 7 days without a visit **unless the page is added to the Home Screen**. Tell people to add it, and to use Backup.
- **Timers** only count and sound while the page is open: there is no background alarm.
- **API key** is kept in the browser, not in a secure store.
- **No "send as a picture"**, no automatic updates screen (the page is always the newest version when opened).
- Files that arrive in a chat (family packs) have to be picked with "Add recipes from family"; tapping a file in the chat does not open the app.

## Install on an iPhone
1. Open the app's web address in **Safari**.
2. Tap the Share button, then **Add to Home Screen**, then **Add**.
3. Open it from the new icon.

## Publishing
`.github/workflows/web.yml` builds and publishes to GitHub Pages when `main` changes. One-time: Settings > Pages > Source: GitHub Actions.
Local build: `EXPO_BASE_URL=/farm-favorites npx expo export --platform web`.

## How it is built
Platform files: `*.web.ts` replace the phone versions (`store`, `photos`, `secrets`, `notify`, `fileIo`, `shareIo`, `updatesIo`, `WebAlert`). Everything else is shared with the Android app.
