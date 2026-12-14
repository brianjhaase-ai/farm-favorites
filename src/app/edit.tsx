import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { takeDraftPhoto, takePendingDraft } from '@/lib/draftStore';
import { canEdit } from '@/lib/family';
import { deletePhotos, keepPhoto } from '@/lib/photos';
import { addUserWord, getMember, getRecipe, getUserWords, listRecipes, saveRecipe } from '@/lib/db';
import { applyFix, check, getDict, type Issue } from '@/lib/spell';
import { stripMarker, toLines } from '@/lib/format';
import { CATEGORIES, emptyDraft, type Recipe, type RecipeDraft } from '@/lib/types';
import { Button, Chip, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

type Vars = { title: string; text: string }[];
const snapshot = (d: RecipeDraft, ing: string, steps: string, vars: Recipe['variations'] | Vars, tags: string[], photo: string | null) =>
  JSON.stringify([d, ing, steps, vars.map((v) => ('lines' in v ? { title: v.title, text: v.lines.join('\n') } : v)), tags, photo]);

export default function EditScreen() {
  const { C, T } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [base, setBase] = useState<Recipe | null>(null);
  const [d, setD] = useState<RecipeDraft>(emptyDraft());
  const [ing, setIng] = useState('');
  const [steps, setSteps] = useState('');
  const [vars, setVars] = useState<{ title: string; text: string }[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [spell, setSpell] = useState<{ field: string; label: string; issue: Issue }[] | null>(null);
  const [spelling, setSpelling] = useState(false);
  const [tagList, setTagList] = useState<string[]>([]);
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [tagText, setTagText] = useState('');
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [start, setStart] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    (async () => {
      const r = id ? await getRecipe(id) : null;
      if (r && !canEdit(r, await getMember())) {
        Alert.alert('This is a family recipe', `${r.authorName || 'Someone'} posted this one, so only they can change it. Tap "Make my copy" on the recipe to get one you can edit.`);
        router.back();
        return;
      }
      const pending = r ? null : takePendingDraft();
      const photo = r ? null : takeDraftPhoto();
      const draft = r ?? pending ?? emptyDraft();
      if (photo) setNewPhoto(photo);
      if (r) setBase(r);
      // A scanned or pasted draft counts as unsaved from the start; a recipe you opened or a blank page does not.
      setStart(pending || photo ? '' : snapshot(draft, draft.ingredients.join('\n'), draft.steps.join('\n'), draft.variations ?? [], draft.tags ?? [], null));
      setD(draft);
      setTagList(draft.tags ?? []);
      listRecipes().then((all) => setKnownTags([...new Set(all.flatMap((x) => x.tags))])).catch(() => {});
      setIng(draft.ingredients.map((l) => l).join('\n'));
      setSteps(draft.steps.join('\n'));
      setVars((draft.variations ?? []).map((v) => ({ title: v.title, text: v.lines.join('\n') })));
      setReady(true);
    })();
  }, [id]);

  const dirty = ready && !saving && !leaving && start !== null && start !== snapshot(d, ing, steps, vars, tagList, newPhoto);
  usePreventRemove(dirty, ({ repeat }) => {
    Alert.alert('Leave without saving?', 'Your changes to this recipe have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => { setLeaving(true); setTimeout(repeat, 0); } },
    ]);
  });

  if (!ready) return null;
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const unclear = /\[unclear\]/i.test(`${d.title}\n${ing}\n${steps}\n${d.notes}`);

  type FieldKey = string;
  const fieldTexts = (): { key: FieldKey; label: string; text: string }[] => [
    { key: 'title', label: 'Title', text: d.title },
    { key: 'description', label: 'Description', text: d.description },
    { key: 'ing', label: 'Ingredients', text: ing },
    { key: 'steps', label: 'Directions', text: steps },
    ...vars.map((v, i) => ({ key: `var${i}`, label: `Variation: ${v.title || i + 1}`, text: v.text })),
    { key: 'notes', label: 'Notes', text: d.notes },
  ];
  const writeField = (key: FieldKey, text: string) => {
    if (key === 'title') set('title', text);
    else if (key === 'description') set('description', text);
    else if (key === 'ing') setIng(text);
    else if (key === 'steps') setSteps(text);
    else if (key === 'notes') set('notes', text);
    else if (key.startsWith('var')) setVars((x) => x.map((y, j) => (`var${j}` === key ? { ...y, text } : y)));
  };
  const runSpell = async (extra: string[] = []) => {
    setSpelling(true);
    await new Promise((r) => setTimeout(r, 30)); // let the "Checking" state paint first
    try {
      const dict = getDict([...(await getUserWords()), ...extra]);
      const found = fieldTexts().flatMap((f) => check(f.text, dict).map((issue) => ({ field: f.key, label: f.label, issue })));
      setSpell(found);
    } catch (e) {
      Alert.alert('Spell check failed', (e as Error).message);
    } finally {
      setSpelling(false);
    }
  };
  const fixIssue = (field: FieldKey, issue: Issue, replacement: string) => {
    const f = fieldTexts().find((x) => x.key === field);
    if (!f) return;
    writeField(field, applyFix(f.text, issue, replacement));
    setSpell((list) => (list ? list.filter((x) => !(x.field === field && x.issue.start === issue.start)).map((x) => (x.field === field && x.issue.start > issue.start ? { ...x, issue: { ...x.issue, start: x.issue.start + replacement.length - (issue.end - issue.start), end: x.issue.end + replacement.length - (issue.end - issue.start) } } : x)) : list));
  };
  const keepWord = async (issue: Issue) => {
    try { await addUserWord(issue.word); } catch { /* the word just stays flagged next time */ }
    setSpell((list) => (list ? list.filter((x) => x.issue.word.toLowerCase() !== issue.word.toLowerCase()) : list));
  };

  const toggleTag = (t: string) => setTagList((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const addTag = () => {
    const t = tagText.trim().replace(/^#+\s*/, '').slice(0, 30);
    if (t) setTagList((x) => (x.some((y) => y.toLowerCase() === t.toLowerCase()) ? x : [...x, t])); // checked inside, so submit + blur cannot add it twice
    setTagText('');
  };
  const suggestedTags = [...new Set([...knownTags, 'Holiday', 'Weeknight', 'Make-ahead', 'Kids', 'Company', 'Grandma'])].filter((t) => !tagList.includes(t));

  const save = async () => {
    if (!d.title.trim()) { Alert.alert('Add a title', 'Give the recipe a name first.'); return; }
    if (savingRef.current) return; // a fast double tap must not make two recipes
    savingRef.current = true;
    // If someone else changed this recipe while it was open here, saving would wipe their change. Ask first.
    if (id && base) {
      const stored = await getRecipe(id).catch(() => null);
      if (stored && stored.updatedAt !== base.updatedAt) {
        const keep = await new Promise<boolean>((done) => Alert.alert('This recipe was changed meanwhile', 'Someone else (or another phone) saved a newer version while you were editing. If you save, your version replaces theirs.', [
          { text: 'Go back', style: 'cancel', onPress: () => done(false) },
          { text: 'Save mine', style: 'destructive', onPress: () => done(true) },
        ]));
        if (!keep) { savingRef.current = false; return; }
      }
    }
    setSaving(true);
    let copied: string | null = null;
    try {
      copied = newPhoto ? keepPhoto(newPhoto) : null;
      const photos = copied ? [...(d.photos ?? []), copied] : d.photos;
      const saved = await saveRecipe({ ...base, ...d, photos, tags: tagList, title: d.title.trim(), ingredients: toLines(ing), steps: toLines(steps), variations: vars.map((v) => ({ title: v.title.trim(), lines: toLines(v.text).map(stripMarker) })).filter((v) => v.title || v.lines.length) });
      router.replace({ pathname: '/recipe/[id]', params: { id: saved.id } });
    } catch (e) {
      if (copied) deletePhotos([copied]); // the save failed, so do not leave the photo copy behind
      savingRef.current = false;
      setSaving(false);
      Alert.alert('Could not save', (e as Error).message);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {unclear ? (
          <View style={{ backgroundColor: C.soft, borderWidth: 1.5, borderColor: C.border, borderRadius: 12, padding: 12, marginBottom: 16 }}>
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
        <Text style={[T.eyebrow, { marginBottom: 6 }]}>Tags</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          {tagList.map((t) => <Chip key={t} label={`${t}  ✕`} active onPress={() => toggleTag(t)} />)}
          {suggestedTags.map((t) => <Chip key={t} label={t} onPress={() => toggleTag(t)} />)}
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Chip label={d.private ? 'Private: not sent to family' : 'Shared with family'} active={!d.private} onPress={() => set('private', !d.private)} />
        </View>
        <Field label="Add your own tag" value={tagText} onChangeText={setTagText} onSubmitEditing={addTag} onBlur={addTag} returnKeyType="done" placeholder="Christmas cookies" />
        <Field label="Ingredients (one per line)" multiline value={ing} onChangeText={setIng} placeholder={'2 cups flour\n1 1/2 tsp salt\n# Filling (start a line with # for a section)'} autoCapitalize="none" />
        <Field label="Directions (one step per line)" multiline value={steps} onChangeText={setSteps} style={{ minHeight: 160 }} />
        <Text style={[T.eyebrow, { marginBottom: 4 }]}>Variations</Text>
        <Text style={[T.small, { marginBottom: 10 }]}>Another way to make it, like a chocolate icing or a gluten-free flour. Each gets its own box on the card.</Text>
        {vars.map((v, i) => (
          <View key={i} style={{ backgroundColor: C.soft, borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <Field label="Variation name" value={v.title} onChangeText={(t) => setVars((x) => x.map((y, j) => (j === i ? { ...y, title: t } : y)))} placeholder="Chocolate icing" />
            <Field label="Details (one per line)" multiline value={v.text} onChangeText={(t) => setVars((x) => x.map((y, j) => (j === i ? { ...y, text: t } : y)))} placeholder={'Full batch: add 1/3 cup cocoa...\nHalf batch: ...'} style={{ minHeight: 100 }} />
            <Button label="Remove this variation" icon="trash-outline" kind="ghost" onPress={() => setVars((x) => x.filter((_, j) => j !== i))} />
          </View>
        ))}
        <Button label="Add a variation" icon="add-circle-outline" kind="ghost" style={{ marginBottom: 20 }} onPress={() => setVars((x) => [...x, { title: '', text: '' }])} />
        <Field label="Notes" multiline value={d.notes} onChangeText={(v) => set('notes', v)} />
        <Field label="From (who gave you this recipe)" value={d.source} onChangeText={(v) => set('source', v)} />
        <Button label="Check spelling" icon="text-outline" kind="ghost" onPress={() => runSpell()} busy={spelling} style={{ marginBottom: 12 }} />
        {spell ? (
          <View style={{ backgroundColor: C.soft, borderRadius: 14, padding: 12, marginBottom: 16 }}>
            {spell.length === 0 ? (
              <Text style={T.body}>No spelling mistakes found. ♥</Text>
            ) : (
              spell.map((x) => (
                <View key={`${x.field}-${x.issue.start}`} style={{ marginBottom: 14 }}>
                  <Text style={T.small}>{x.label}</Text>
                  <Text style={[T.body, { marginBottom: 6 }]}>“{x.issue.word}” — did you mean:</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {x.issue.suggestions.map((sg) => <Chip key={sg} label={sg} onPress={() => fixIssue(x.field, x.issue, sg)} />)}
                    <Chip label="It's right" onPress={() => keepWord(x.issue)} />
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}
        <Button label="Save recipe" icon="checkmark" onPress={save} busy={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
