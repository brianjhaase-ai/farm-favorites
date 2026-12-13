/** The look of the app, as named colors ("tokens"). Values come from the approved brand brief. */
export type ThemeId = 'sage-garden' | 'barn-red' | 'delft-blue' | 'evening-kitchen' | 'large-print';

export type Tokens = {
  page: string; // app background
  surface: string; // cards, inputs, sheets
  text: string;
  textSecondary: string;
  accent: string; // primary buttons, links, selected states
  accentPressed: string;
  onAccent: string; // text and icons on the accent colour
  soft: string; // soft chips, notes, selected backgrounds
  border: string; // borders of inputs and controls (3:1 or better against the page)
  decoration: string; // dividers and quiet details
  danger: string; // errors and delete
  dark: boolean;
};

export const THEMES: Record<ThemeId, { label: string; blurb: string; tokens: Tokens }> = {
  'sage-garden': {
    label: 'Sage Garden', blurb: 'Calm green. The default.',
    tokens: { page: '#f4f1e4', surface: '#fdfcf6', text: '#26301f', textSecondary: '#55604a', accent: '#3f6b3a', accentPressed: '#31552d', onAccent: '#ffffff', soft: '#e3ead3', border: '#7d8f71', decoration: '#b9cfa8', danger: '#a32d20', dark: false },
  },
  'barn-red': {
    label: 'Barn Red', blurb: 'Warm cream and red.',
    tokens: { page: '#fbf4e6', surface: '#fffdf8', text: '#3b2a20', textSecondary: '#6a5a4e', accent: '#a63d2f', accentPressed: '#8a3125', onAccent: '#ffffff', soft: '#f6e7d8', border: '#9c8671', decoration: '#e3b2a8', danger: '#a32d20', dark: false },
  },
  'delft-blue': {
    label: 'Delft Blue', blurb: 'Crisp blue and white.',
    tokens: { page: '#f4f7fa', surface: '#ffffff', text: '#1f2a37', textSecondary: '#4d5b6b', accent: '#2d5a8c', accentPressed: '#21466f', onAccent: '#ffffff', soft: '#e1eaf4', border: '#798ea6', decoration: '#b5c9e0', danger: '#a32d20', dark: false },
  },
  'evening-kitchen': {
    label: 'Evening Kitchen', blurb: 'Dark, easy on the eyes at night.',
    tokens: { page: '#1f1a17', surface: '#2a2420', text: '#f3e9dc', textSecondary: '#c0b2a2', accent: '#f08a6d', accentPressed: '#d87559', onAccent: '#1f1a17', soft: '#3a302a', border: '#8a7a6c', decoration: '#5a3f36', danger: '#ff9d8a', dark: true },
  },
  'large-print': {
    label: 'Large Print', blurb: 'Black on white, strongest contrast.',
    tokens: { page: '#ffffff', surface: '#ffffff', text: '#000000', textSecondary: '#333333', accent: '#8a1c10', accentPressed: '#68140c', onAccent: '#ffffff', soft: '#eeeeee', border: '#000000', decoration: '#d9d9d9', danger: '#8a1c10', dark: false },
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const DEFAULT_THEME: ThemeId = 'sage-garden';
export const TEXT_SCALES = [1, 1.15, 1.3, 1.5] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export type Prefs = { theme: ThemeId; followSystem: boolean; textScale: TextScale };
export const DEFAULT_PREFS: Prefs = { theme: DEFAULT_THEME, followSystem: false, textScale: 1 };

/** Which theme is actually shown: the chosen one, or Evening Kitchen when "match my phone" is on and the phone is dark. */
export function effectiveTheme(p: Prefs, systemDark: boolean): ThemeId {
  if (p.followSystem) {
    if (systemDark) return 'evening-kitchen';
    return p.theme === 'evening-kitchen' ? DEFAULT_THEME : p.theme;
  }
  return p.theme;
}

/** Read saved preferences back safely: anything odd falls back to the defaults. */
export function parsePrefs(raw: Record<string, string | null | undefined>): Prefs {
  const theme = THEME_IDS.find((t) => t === raw.theme) ?? DEFAULT_THEME;
  const scale = TEXT_SCALES.find((s) => String(s) === raw.textScale) ?? 1;
  return { theme, followSystem: raw.followSystem === '1', textScale: scale };
}
