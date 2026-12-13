# Instructions for AI assistants working in this repo

## How to work with the owner (standing instruction, applies to every session)

- **Do everything you can yourself before handing anything to the owner.** Spending extra tokens on checking, testing and trying is fine. Do not push work onto the owner that you could do.
- **Before asking the owner to do a step, try it first.** Check your tools, files, network access and connectors. If you are blocked, say exactly what blocked you and what you already tried.
- **Never build a plan on a capability you have not verified.** Examples: a shared folder, the desktop app, Node on the owner's computer, an API key, network access to a provider. Check the facts, or ask what device the owner is on, before planning around it. The owner uses an Android phone and a Chromebook, so there is no desktop-app folder sharing and no local Node.
- **If the owner shares something (a photo, a file, text), find where it landed and use it.** Don't ask for it again until you have looked.
- **Walk-throughs: one step at a time**, with direct links, and wait for the owner to say "done". Keep replies short.
- **Never put API keys, passwords or signing material in chat or in this repo.** The owner enters keys on their own device.

## Project facts

- Expo (SDK 58) React Native app, Android first. See `docs/PLAN.md` and `README.md`.
- Release flow is in `docs/RELEASING.md`. Releases come from CI when `version` in `package.json` has no release yet.
- Run `npx tsc --noEmit`, `npx eslint .` and `npx jest` before declaring work done.
