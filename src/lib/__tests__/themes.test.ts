import { DEFAULT_PREFS, effectiveTheme, parsePrefs, THEMES, THEME_IDS } from '../../ui/themes';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('theme contrast', () => {
  for (const id of THEME_IDS) {
    const C = THEMES[id].tokens;
    const text: [string, string, string][] = [
      ['text', C.text, C.page], ['text on card', C.text, C.surface], ['secondary', C.textSecondary, C.page], ['secondary on card', C.textSecondary, C.surface],
      ['secondary on soft', C.textSecondary, C.soft], ['accent text on page', C.accent, C.page], ['accent text on card', C.accent, C.surface], ['accent text on soft', C.accent, C.soft],
      ['on accent', C.onAccent, C.accent], ['on accent pressed', C.onAccent, C.accentPressed], ['danger on page', C.danger, C.page], ['danger on card', C.danger, C.surface],
      ['text on soft', C.text, C.soft],
    ];
    test.each(text)(`${id}: ${'%s'} >= 4.5`, (_n, fg, bg) => { expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5); });
    test(`${id}: borders and focus >= 3`, () => {
      expect(ratio(C.border, C.page)).toBeGreaterThanOrEqual(3);
      expect(ratio(C.border, C.surface)).toBeGreaterThanOrEqual(3);
      expect(ratio(C.accent, C.page)).toBeGreaterThanOrEqual(3);
    });
  }
});

describe('prefs', () => {
  test('defaults and parsing', () => {
    expect(parsePrefs({})).toEqual(DEFAULT_PREFS);
    expect(parsePrefs({ theme: 'barn-red', followSystem: '0', textScale: '1.3' }).textScale).toBe(1.3);
    expect(parsePrefs({ theme: 'nope', textScale: '9' }).theme).toBe(DEFAULT_PREFS.theme);
  });
  test('follow system', () => {
    expect(effectiveTheme({ ...DEFAULT_PREFS, followSystem: true }, true)).toBe('evening-kitchen');
    expect(effectiveTheme({ ...DEFAULT_PREFS, theme: 'barn-red', followSystem: true }, false)).toBe('barn-red');
  });
});
