import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { takePendingDraft } from '@/lib/draftStore';
import { getRecipe, saveRecipe } from '@/lib/db';
import { stripMarker, toLines } from '@/lib/format';
import { CATEGORIES, emptyDraft, type Recipe, type RecipeDraft } from '@/lib/types';
import { Button, Chip, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { C, S, T } from '@/ui/theme';

export default function EditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [base, setBase] = useState<Recipe | null>(null);
  const [d, setD] = useState<RecipeDraft>(emptyDraft());
  const [ing, setIng] = useState('');
  const [steps, setSteps] = useState('');
  const [vars, setVars] = useState<{ title: string; text: string }[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const r = id ? await getRecipe(id) : null;
      const draft = r ?? takePendingDraft() ?? emptyDraft();
      if (r) setBase(r);
      setD(draft);
      setIng(draft.ingredients.map((l) => l).join('\n'));
      setSteps(draft.steps.join('\n'));
      setVars((draft.variations ?? []).map((v) => ({ title: v.title, text: v.lines.join('\n') })));
      setReady(true);
    })();
  }, [id]);

  if (!ready) return null;
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const unclear = /\[unclear\]/i.test(`${d.title}\n${ing}\n${steps}\n${d.notes}`);

  const save = async () => {
    if (!d.title.trim()) { Alert.alert('Add a title', 'Give the recipe a name first.'); return; }
    setSaving(true);
    try {
      const saved = await saveRecipe({ ...base, ...d, title: d.title.trim(), ingredients: toLines(ing), steps: toLines(steps), variations: vars.map((v) => ({ title: v.title.trim(), lines: toLines(v.text).map(stripMarker) })).filter((v) => v.title || v.lines.length) });
      router.replace({ pathname: '/recipe/[id]', params: { id: saved.id } });
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not save', (e as Error).message);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {unclear ? (
          <View style={{ backgroundColor: '#fff3cd', borderRadius: 12, padding: 12, marginBottom: 16 }}>
            <Text style={T.body}>Some words were hard to read and are marked [unclear]. Check them against the original, then fix.</Text>
          </View>
        ) : null}
        <Field label="Title" value={d.title} onChangeText={(v) => set('title', v)} placeholder="Grandma's apple pie" />
        <Field label="Short description" value={d.description} onChangeText={(v) => set('description', v)} />
        <Text style={[T.eyebrow, { marginBottom: 6 }]}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
          {CATEGORIES.map((c) => <Chip key={c} label={c} active={d.category === c} onPress={() => set('category', d.category === c ? '' : c)} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Serves" value={d.servings} onChangeText={(v) => set('servings', v)} /></View>
          <View style={{ flex: 1 }}><Field label="Prep" value={d.prepTime} onChangeText={(v) => set('prepTime', v)} /></View>
          <View style={{ flex: 1 }}><Field label="Cook" value={d.cookTime} onChangeText={(v) => set('cookTime', v)} /></View>
        </View>
        <Field label="Ingredients (one per line)" multiline value={ing} onChangeText={setIng} placeholder={'2 cups flour\n1 1/2 tsp salt\n# Filling (start a line with # for a section)'} autoCapitalize="none" />
        <Field label="Directions (one step per line)" multiline value={steps} onChangeText={setSteps} style={{ minHeight: 160 }} />
        <Text style={[T.eyebrow, { marginBottom: 4 }]}>Variations</Text>
        <Text style={[T.small, { marginBottom: 10 }]}>Another way to make it, like a chocolate icing or a gluten-free flour. Each gets its own box on the card.</Text>
        {vars.map((v, i) => (
          <View key={i} style={{ backgroundColor: C.sage, borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <Field label="Variation name" value={v.title} onChangeText={(t) => setVars((x) => x.map((y, j) => (j === i ? { ...y, title: t } : y)))} placeholder="Chocolate icing" />
            <Field label="Details (one per line)" multiline value={v.text} onChangeText={(t) => setVars((x) => x.map((y, j) => (j === i ? { ...y, text: t } : y)))} placeholder={'Full batch: add 1/3 cup cocoa...\nHalf batch: ...'} style={{ minHeight: 100 }} />
            <Button label="Remove this variation" icon="trash-outline" kind="ghost" onPress={() => setVars((x) => x.filter((_, j) => j !== i))} />
          </View>
        ))}
        <Button label="Add a variation" icon="add-circle-outline" kind="ghost" style={{ marginBottom: 20 }} onPress={() => setVars((x) => [...x, { title: '', text: '' }])} />
        <Field label="Notes" multiline value={d.notes} onChangeText={(v) => set('notes', v)} />
        <Field label="From (who gave you this recipe)" value={d.source} onChangeText={(v) => set('source', v)} />
        <Button label="Save recipe" icon="checkmark" onPress={save} busy={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
