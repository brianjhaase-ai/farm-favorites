import React from 'react';
import { PixelRatio, Text as RNText, StyleSheet, type TextProps } from 'react-native';
import { familyForWeight } from './fonts';
import { useTheme } from './theme';

/**
 * App-wide Text. Picks the Inter file matching the requested fontWeight (custom fonts on Android need one
 * family per weight; an explicit fontFamily such as the Lora heading font wins), and applies this person's
 * text-size choice (100%, 115%, 130%, 150%) to every size and line height.
 */
export function Text({ style, ...rest }: TextProps) {
  const { scale: chosen } = useTheme();
  // The phone's own large-text setting already enlarges text; our setting adds to it, but never past about 2x in total, so layouts keep working.
  const system = Math.max(1, PixelRatio.getFontScale());
  const scale = Math.max(1, Math.min(chosen, 2 / system));
  const flat = StyleSheet.flatten(style) ?? {};
  const grow = scale !== 1 && flat.fontSize ? { fontSize: flat.fontSize * scale, ...(flat.lineHeight ? { lineHeight: flat.lineHeight * scale } : {}) } : null;
  if (flat.fontFamily) return <RNText {...rest} style={[style, grow]} />;
  return <RNText {...rest} style={[style, { fontFamily: familyForWeight(flat.fontWeight as string | undefined), fontWeight: 'normal' }, grow]} />;
}
