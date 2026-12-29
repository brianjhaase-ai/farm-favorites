import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prettyFractions } from '@/lib/format';
import { factorForLimit, limitChoices } from '@/lib/scale';
import { Button, Field } from './components';
import { Text } from './Text';
import { useTheme } from './theme';

/** Bottom sheet: pick the ingredient that limits the batch, say how much you have, and the whole recipe is scaled to fit. */
export function ScaleToHaveSheet({ visible, ingredients, onClose, onScale }: { visible: boolean; ingredients: string[]; onClose: () => void; onScale: (factor: number, label: string) => void }) {
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: '#00000066' }} onPress={onClose} />
      {visible ? <Body ingredients={ingredients} onClose={onClose} onScale={onScale} /> : null}
    </Modal>
  );
}

function Body({ ingredients, onClose, onScale }: { ingredients: string[]; onClose: () => void; onScale: (factor: number, label: string) => void }) {
  const { C, T } = useTheme();
  const insets = useSafeAreaInsets();
  const choices = limitChoices(ingredients);
  const [picked, setPicked] = useState<string | null>(null);
  const [have, setHave] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const go = () => {
    if (!picked) return;
    const r = factorForLimit(picked, have);
    if (!r.ok) { setErr(r.error); return; }
    onScale(r.factor, r.label);
    onClose();
  };

  return (
    <View style={{ backgroundColor: C.page, maxHeight: '85%', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18 }} keyboardShouldPersistTaps="handled">
        <Text style={T.eyebrow}>Make it with what I have</Text>
        {!choices.length ? <Text style={T.body}>None of this recipe&apos;s ingredients start with an amount, so there is nothing to scale from.</Text> : null}
        {choices.length && !picked ? (
          <>
            <Text style={[T.h2, { marginBottom: 6 }]}>Which ingredient limits you?</Text>
            <Text style={[T.small, { marginBottom: 10 }]}>Pick the one you only have so much of, like the meat or the eggs.</Text>
            {choices.map((c, i) => (
              <Pressable key={`${i}-${c.line}`} accessibilityRole="button" accessibilityLabel={`Scale to my ${c.name}`} onPress={() => { setPicked(c.line); setErr(null); }}
                style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: C.decoration }}>
                <Text style={T.body}>{prettyFractions(c.amountText)}</Text>
              </Pressable>
            ))}
          </>
        ) : null}
        {picked ? (
          <>
            <Text style={[T.h2, { marginBottom: 6 }]}>{prettyFractions(picked.split(',')[0])}</Text>
            <Text style={[T.small, { marginBottom: 10 }]}>How much do you have? Type a number, or a number and unit, like 5, 3 1/2 lb or 40 oz.</Text>
            <Field label="How much I have" value={have} onChangeText={(t) => { setHave(t); setErr(null); }} autoCapitalize="none" autoCorrect={false} placeholder="5 lb" onSubmitEditing={go} />
            {err ? <Text style={[T.small, { color: C.danger, marginBottom: 8 }]} accessibilityLiveRegion="polite">{err}</Text> : null}
            <Button label="Scale the whole recipe" icon="scale-outline" onPress={go} disabled={!have.trim()} />
            <View style={{ height: 10 }} />
            <Button label="Pick a different ingredient" kind="ghost" onPress={() => { setPicked(null); setHave(''); setErr(null); }} />
          </>
        ) : null}
        <View style={{ height: 10 }} />
        <Button label="Cancel" kind="ghost" onPress={onClose} />
      </ScrollView>
    </View>
  );
}
