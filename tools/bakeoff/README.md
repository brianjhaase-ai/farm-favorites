# Handwriting bake-off

Finds out which AI model reads **your** handwritten recipe cards best, and what each scan costs.

1. Make a folder (e.g. `cards/`) with 8 to 12 photos of real cards, from neat to messy. Keep each photo under 3.5 MB.
2. Optional but best: next to each photo, type out what the card really says into a same-named `.txt` file
   (`gran-pie.jpg` + `gran-pie.txt`). That lets the script score accuracy. Without it, compare replies by eye in `report.md`.
3. Check `models.json`: model ids and prices change, so confirm them on each provider's pricing page.
4. Set the keys for the providers you want to test (any subset works) and run:

```
ANTHROPIC_API_KEY=... GEMINI_API_KEY=... OPENAI_API_KEY=... node bakeoff.mjs ./cards
```

Needs Node 18 or newer, nothing to install. Keys are sent only to that provider's own API. Your photos are sent to every provider you enable, so use cards you are happy to share. Results land in `report.md` and `results.json`.
