import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { useTheme } from './theme';

/** Pill button: solid accent, or a ghost outline. Always a clear text label, at least 50 high. */
export function Button({ label, onPress, icon, kind = 'primary', busy, disabled, style }: {
  label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; kind?: 'primary' | 'ghost' | 'danger';
  busy?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const { C } = useTheme();
  const off = !!disabled;
  const fg = off ? C.textSecondary : kind === 'primary' ? C.onAccent : kind === 'danger' ? C.danger : C.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        kind === 'primary' && { backgroundColor: pressed ? C.accentPressed : C.accent },
        kind === 'ghost' && { borderWidth: 1.5, borderColor: C.accent, backgroundColor: pressed ? C.soft : 'transparent' },
        kind === 'danger' && { borderWidth: 1.5, borderColor: C.danger, backgroundColor: pressed ? C.soft : 'transparent' },
        // Unavailable: a flat grey-ish fill with a plain outline and dim text, so it reads as "off" without relying on faintness alone.
        off && { backgroundColor: C.soft, borderWidth: 1.5, borderColor: C.decoration },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 17, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

/** A filter or choice. The chosen one is filled and also shows a check mark, so it is not only a colour. */
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const { C } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { borderColor: C.border, backgroundColor: pressed ? C.soft : C.surface }, active && { backgroundColor: C.accent, borderColor: C.accent }]}
    >
      {active ? <Ionicons name="checkmark" size={18} color={C.onAccent} /> : null}
      <Text style={{ color: active ? C.onAccent : C.accent, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...rest }: TextInputProps & { label: string }) {
  const { C, T, scale } = useTheme();
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[T.eyebrow, { marginBottom: 6 }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={C.textSecondary}
        {...rest}
        style={[styles.input, { backgroundColor: C.surface, borderColor: C.border, color: C.text, fontSize: 18 * scale }, rest.multiline && { minHeight: 120, textAlignVertical: 'top' }, rest.style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, paddingHorizontal: 22, paddingVertical: 8, borderRadius: 999 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, minHeight: 48, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52 },
});
