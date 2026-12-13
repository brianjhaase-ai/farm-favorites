import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askSubstitute } from '@/lib/askSub';
import { getApiKey } from '@/lib/secrets';
import { prettyFractions } from '@/lib/format';
import { findSubstitutes } from '@/lib/subs';
import { Button } from './components';
import { Text } from './Text';
import { useTheme } from './theme';

/** Bottom sheet: substitutes for one ingredient. Built-in ones show at once; Claude answers on request. */
export function SubstituteSheet({ line, recipeTitle, ingredients, onClose }: { line: string | null; recipeTitle: string; ingredients: string[]; onClose: () => void }) {
  return (
    <Modal transparent animationType="slide" visible={line !== null} onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close substitutes" style={{ flex: 1, backgroundColor: '#00000066' }} onPress={onClose} />
      {line !== null ? <SheetBody key={line} line={line} recipeTitle={recipeTitle} ingredients={ingredients} onClose={onClose} /> : null}
    </Modal>
  );
}

// Keyed by the ingredient line, so asking about a different ingredient starts with a clean slate.
function SheetBody({ line, recipeTitle, ingredients, onClose }: { line: string; recipeTitle: string; ingredients: string[]; onClose: () => void }) {
  const { C, T } = useTheme();
  const insets = useSafeAreaInsets();
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const built = findSubstitutes(line);
  const ask = async () => {
    setBusy(true); setErr(null); setAnswer(null);
    try {
      const key = await getApiKey();
      if (!key) throw new Error('Add your Anthropic key in Settings first, then ask again.');
      setAnswer(await askSubstitute(key, { ingredient: line, recipeTitle, otherIngredients: ingredients.filter((x) => x !== line && !x.startsWith('#')), wish }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
      <View style={{ backgroundColor: C.page, maxHeight: '85%', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18 }} keyboardShouldPersistTaps="handled">
          <Text style={T.eyebrow}>Substitutes for</Text>
          <Text style={[T.h2, { marginBottom: 12 }]}>{prettyFractions(line)}</Text>

          {built ? (
            <View style={{ backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.decoration, padding: 14, marginBottom: 14 }}>
              <Text style={[T.small, { marginBottom: 6 }]}>{built.name}: {built.basis}, use</Text>
              {built.options.map((o, i) => (
                <View key={i} style={{ marginVertical: 5 }}>
                  <Text style={[T.body, { fontWeight: '600' }]}>{i + 1 > 1 ? 'Or ' : ''}{prettyFractions(o.text)}</Text>
                  {o.note ? <Text style={T.small}>{o.note}</Text> : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={[T.body, { color: C.textSecondary, marginBottom: 14 }]}>Nothing built in for this one. You can ask Claude below.</Text>
          )}

          <Text style={[T.eyebrow, { marginBottom: 6 }]}>Ask Claude</Text>
          <TextInput
            accessibilityLabel="What do you need?"
            value={wish}
            onChangeText={setWish}
            placeholder="Optional: I'm out of it, dairy-free, nut allergy…"
            placeholderTextColor={C.textSecondary}
            multiline
            style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.decoration, borderRadius: 12, padding: 12, fontSize: 16, color: C.text, minHeight: 60, marginBottom: 10 }}
          />
          <Button label="Ask Claude" icon="sparkles-outline" onPress={ask} busy={busy} />
          <Text style={[T.small, { marginTop: 6 }]}>Uses your Anthropic key. Costs about a cent or two.</Text>
          {answer ? (
            <View style={{ backgroundColor: C.soft, borderRadius: 12, padding: 12, marginTop: 12 }}>
              <Text style={T.body} selectable>{prettyFractions(answer)}</Text>
            </View>
          ) : null}
          {err ? <Text style={[T.body, { color: C.danger, marginTop: 12 }]}>{err}</Text> : null}
          <Button label="Close" kind="ghost" onPress={onClose} style={{ marginTop: 16 }} />
        </ScrollView>
      </View>
  );
}
