/** Family Favorites: a warm family-kitchen look. Barn red, cream paper, gingham trim. */
export const C = {
  primary: '#a63d2f',
  primary2: '#8a3125',
  sage: '#f6e7d8', // soft blush/tan fill for chips and notes
  sage2: '#e6cfb6',
  sageInk: '#8a5a3c',
  bg: '#fbf4e6',
  white: '#fffdf8',
  ink: '#3b2a20',
  muted: '#6a5a4e',
  line: '#ead9c4',
  edge: '#9c8671', // borders of inputs and chips: 3.2:1 against the page, enough to see,
  accent: '#a63d2f',
  danger: '#a63d2f',
};

export const S = { pad: 18, radius: 16 };

export const T = {
  brand: { fontSize: 28, fontFamily: 'CormorantGaramond_700Bold', color: C.primary, letterSpacing: 0.4 },
  title: { fontSize: 34, fontFamily: 'CormorantGaramond_700Bold', color: C.primary, lineHeight: 36 },
  h2: { fontSize: 24, fontFamily: 'CormorantGaramond_700Bold', color: C.primary },
  body: { fontSize: 18, color: C.ink, lineHeight: 27 },
  small: { fontSize: 16, color: C.muted, lineHeight: 22 },
  eyebrow: { fontSize: 14, fontWeight: '700' as const, color: C.sageInk, letterSpacing: 1.2, textTransform: 'uppercase' as const },
};
