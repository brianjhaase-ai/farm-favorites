import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Platform, Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { useTheme } from './theme';

export type ShareKind = 'image' | 'pdf' | 'text';

const OPTIONS: { kind: ShareKind; icon: keyof typeof Ionicons.glyphMap; title: string; sub: string }[] = [
  { kind: 'image', icon: 'image-outline', title: 'Send as a picture', sub: 'Best for text messages' },
  { kind: 'pdf', icon: 'document-text-outline', title: 'Send as a PDF', sub: 'Good for email and printing' },
  { kind: 'text', icon: 'chatbubble-ellipses-outline', title: 'Send as plain text', sub: 'Pastes right into a message' },
];

/** Bottom sheet: pick how to share the recipe. */
export function ShareSheet({ visible, onClose, onPick, hasHandwriting, withHandwriting, onToggleHandwriting }: {
  visible: boolean; onClose: () => void; onPick: (k: ShareKind) => void;
  hasHandwriting?: boolean; withHandwriting?: boolean; onToggleHandwriting?: (v: boolean) => void;
}) {
  const { C, T } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close share options" style={{ flex: 1, backgroundColor: '#00000066' }} onPress={onClose} />
      <View style={{ backgroundColor: C.page, padding: 18, paddingBottom: insets.bottom + 18, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
        <Text style={[T.h2, { marginBottom: 10 }]}>Share this recipe</Text>
        {hasHandwriting ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.soft, borderRadius: 14, padding: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.text }}>Include the handwriting</Text>
              <Text style={T.small}>Adds the photo of the original card to a picture or PDF. Not used for plain text.</Text>
            </View>
            <Switch accessibilityLabel="Include the handwriting" value={!!withHandwriting} onValueChange={(v) => onToggleHandwriting?.(v)} trackColor={{ true: C.accent, false: C.decoration }} />
          </View>
        ) : null}
        {OPTIONS.filter((o) => !(Platform.OS === 'web' && o.kind === 'image')).map((o) => (
          <Pressable
            key={o.kind}
            accessibilityRole="button"
            accessibilityLabel={`${o.title}. ${o.sub}`}
            onPress={() => { onClose(); setTimeout(() => onPick(o.kind), Platform.OS === 'ios' ? 400 : 0); }} // iPhone needs the sheet gone before another opens
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.decoration, padding: 14, marginTop: 10, opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={o.icon} size={24} color={C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>{o.title}</Text>
              <Text style={T.small}>{o.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.textSecondary} />
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}
