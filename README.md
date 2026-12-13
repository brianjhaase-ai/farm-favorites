# Family Favorites

A recipe box for the Haasewald family (name is a placeholder). Android app built with Expo / React Native.

- **Recipe cards**: warm family-kitchen look (heart, barn red, cream, gingham trim), large readable type, fractions shown as ½ ¼.
- **Scan a handwritten recipe**: take or choose a photo; Claude reads it into a card you review and fix before saving. The original photo is kept with the recipe. Unclear words are marked `[unclear]`.
- **Paste or dictate**: paste text (or dictate with the keyboard mic) and it is split into ingredients and directions.
- **Share** with one tap (Share button, or the share icon at the top) as a **picture** (best in text messages), a **PDF** (email, print) or **plain text** pasted into a message.
- **Keep screen on** while cooking, **print**, **favorites**, search by name or ingredient.
- **Back up and restore** recipes as a file.
- **In-app update**: when a new version is released, the app shows "New version ready" with an **Update now** button.

Reading handwriting needs an Anthropic API key (Settings). Photos are sent to Anthropic for reading; the key stays in the phone's secure storage. Everything else works without a key.

## Develop

```bash
npm ci
npm test && npm run typecheck && npm run lint
npx expo run:android      # needs Android SDK + device/emulator (camera, share and sqlite need a real build, not Expo Go)
```

Layout: `src/lib` logic and IO (tests in `__tests__`), `src/ui` components and theme, `src/app` screens (expo-router). Plan and decisions: [docs/PLAN.md](docs/PLAN.md). Brand assets: `assets/brand/`.

## Releases and updates

See [docs/RELEASING.md](docs/RELEASING.md). Important: the update button reads GitHub Releases without a password, so the repository must be **public**, or releases must live in a public repo.
