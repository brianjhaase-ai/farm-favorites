import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { C, T } from './theme';

/** Pill button, like the shop site: forest fill or ghost outline. */
export function Button({ label, onPress, icon, kind = 'primary', busy, disabled, style }: {
  label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; kind?: 'primary' | 'ghost' | 'danger';
  busy?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        kind === 'primary' && { backgroundColor: C.primary },
        kind === 'ghost' && { borderWidth: 1.5, borderColor: C.primary },
        kind === 'danger' && { borderWidth: 1.5, borderColor: C.danger },
        (disabled || busy) && { opacity: 0.6 },
        disabled && kind === 'primary' && { backgroundColor: '#9a8878' },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: C.primary, borderColor: C.primary }]}
    >
      <Text style={{ color: active ? '#fff' : C.primary, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...rest }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[T.eyebrow, { marginBottom: 6 }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={C.muted}
        {...rest}
        style={[styles.input, rest.multiline && { minHeight: 120, textAlignVertical: 'top' }, rest.style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, paddingHorizontal: 22, borderRadius: 999 },
  chip: { paddingHorizontal: 16, minHeight: 48, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  input: { backgroundColor: C.white, borderColor: C.edge, borderWidth: 1, borderRadius: 12, color: C.ink, fontSize: 18, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52 },
});
