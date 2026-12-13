/** Haasewald brand (from the Haasewald shop site): forest green, sage, cream, Cormorant Garamond + Inter. */
export const C = {
  forest: '#1f3a2e',
  forest2: '#2d4c3c',
  sage: '#e4eadf',
  sage2: '#cdd8c6',
  sageInk: '#5d7360',
  bg: '#f8f6f1',
  white: '#ffffff',
  ink: '#1d231f',
  muted: '#666c64',
  line: '#e7e2d8',
  accent: '#9b3d2a',
  danger: '#9b3d2a',
  onForest: '#e8efe6',
};

export const S = { pad: 18, radius: 16 };

export const T = {
  brand: { fontSize: 26, fontFamily: 'CormorantGaramond_700Bold', color: C.forest, letterSpacing: 0.5 },
  title: { fontSize: 34, fontFamily: 'CormorantGaramond_700Bold', color: C.forest, lineHeight: 36 },
  h2: { fontSize: 24, fontFamily: 'CormorantGaramond_700Bold', color: C.forest },
  body: { fontSize: 16, color: C.ink, lineHeight: 24 },
  small: { fontSize: 14, color: C.muted, lineHeight: 20 },
  eyebrow: { fontSize: 12, fontWeight: '700' as const, color: C.sageInk, letterSpacing: 1.9, textTransform: 'uppercase' as const },
};
