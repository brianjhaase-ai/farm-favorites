import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { getMeta, setMeta } from '@/lib/db';
import { DEFAULT_PREFS, effectiveTheme, parsePrefs, THEMES, type Prefs, type Tokens } from './themes';

export const S = { pad: 18, radius: 16 };

/** Text styles for a theme. Sizes follow the brand brief: body 18, supporting 16, titles 24 to 32. */
export function typographyFor(C: Tokens) {
  return {
    brand: { fontSize: 28, fontFamily: 'Lora_700Bold', color: C.accent, letterSpacing: 0.2 },
    title: { fontSize: 32, fontFamily: 'Lora_700Bold', color: C.accent, lineHeight: 40 },
    h2: { fontSize: 24, fontFamily: 'Lora_700Bold', color: C.accent, lineHeight: 32 },
    body: { fontSize: 18, color: C.text, lineHeight: 27 },
    small: { fontSize: 16, color: C.textSecondary, lineHeight: 22 },
    eyebrow: { fontSize: 16, fontWeight: '700' as const, color: C.textSecondary, letterSpacing: 0.3 },
  };
}
export type Typography = ReturnType<typeof typographyFor>;

type Ctx = { C: Tokens; T: Typography; scale: number; prefs: Prefs; themeId: string; setPrefs: (p: Partial<Prefs>) => void };
const defaultTokens = THEMES['sage-garden'].tokens;
const ThemeCtx = createContext<Ctx>({ C: defaultTokens, T: typographyFor(defaultTokens), scale: 1, prefs: DEFAULT_PREFS, themeId: 'sage-garden', setPrefs: () => {} });

export const useTheme = () => useContext(ThemeCtx);

const KEYS = { theme: 'pref_theme', followSystem: 'pref_follow_system', textScale: 'pref_text_scale' } as const;

/** Loads this person's saved look before the app draws. Calls onReady once the preferences are known. */
export function usePrefsLoader(): { prefs: Prefs; loaded: boolean; update: (p: Partial<Prefs>) => void } {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const [theme, follow, scale] = await Promise.all([getMeta(KEYS.theme), getMeta(KEYS.followSystem), getMeta(KEYS.textScale)]);
      if (alive) setPrefs(parsePrefs({ theme, followSystem: follow, textScale: scale }));
    })().catch(() => {}).finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);
  const update = useCallback((p: Partial<Prefs>) => {
    setPrefs((cur) => ({ ...cur, ...p }));
    if (p.theme !== undefined) void setMeta(KEYS.theme, p.theme).catch(() => {});
    if (p.followSystem !== undefined) void setMeta(KEYS.followSystem, p.followSystem ? '1' : '0').catch(() => {});
    if (p.textScale !== undefined) void setMeta(KEYS.textScale, String(p.textScale)).catch(() => {});
  }, []);
  return { prefs, loaded, update };
}

export function ThemeProvider({ prefs, update, children }: { prefs: Prefs; update: (p: Partial<Prefs>) => void; children: React.ReactNode }) {
  const systemDark = useColorScheme() === 'dark';
  const id = effectiveTheme(prefs, systemDark);
  const value = useMemo<Ctx>(() => {
    const C = THEMES[id].tokens;
    return { C, T: typographyFor(C), scale: prefs.textScale, prefs, themeId: id, setPrefs: update };
  }, [id, prefs, update]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
