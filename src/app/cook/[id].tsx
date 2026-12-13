import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getRecipe } from '@/lib/db';
import { headingText, isHeading, prettyFractions } from '@/lib/format';
import { scaleRecipe } from '@/lib/scale';
import { formatClock, findTimes, type Timer } from '@/lib/timers';
import { timerStore, useTimers } from '@/lib/timerRuntime';
import type { Recipe } from '@/lib/types';
import { Button, Chip } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

const QUICK = [1, 5, 10, 15, 30];

/** Cook mode: one big step at a time, the screen stays on, and timers are a tap away. */
export default function CookMode() {
  const { C, T } = useTheme();
  useKeepAwake();
  const { id, scale } = useLocalSearchParams<{ id: string; scale?: string }>();
  const insets = useSafeAreaInsets();
  const [r, setR] = useState<Recipe | null | undefined>(undefined);
  const [i, setI] = useState(0);
  const [showIng, setShowIng] = useState(false);
  const timers = useTimers();

  useEffect(() => { getRecipe(id).then(setR).catch(() => setR(null)); }, [id]);

  const shown = useMemo(() => (r ? scaleRecipe(r, Number(scale) > 0 ? Number(scale) : 1) : null), [r, scale]);
  const steps = useMemo(() => {
    let heading = '';
    const out: { text: string; heading: string }[] = [];
    for (const l of shown?.steps ?? []) {
      if (isHeading(l)) heading = headingText(l);
      else out.push({ text: l, heading });
    }
    return out;
  }, [shown]);

  if (r === undefined) return null;
  if (r === null || !shown) return <Text style={[T.body, { padding: 24 }]}>This recipe could not be found.</Text>;
  if (!steps.length) return <Text style={[T.body, { padding: 24 }]}>This recipe has no directions to cook from yet. Add some with Edit.</Text>;

  const step = steps[Math.min(i, steps.length - 1)];
  const times = findTimes(step.text);
  const start = (label: string, seconds: number) => void timerStore.start(`${shown.title}: ${label}`, seconds);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <View style={{ paddingHorizontal: S.pad, paddingTop: 4 }}>
        <Text style={T.eyebrow}>{shown.title}</Text>
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
          {steps.map((_, k) => <View key={k} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k <= i ? C.accent : C.decoration }} />)}
        </View>
        <Text style={[T.small, { marginTop: 6 }]}>Step {i + 1} of {steps.length}{step.heading ? `  ·  ${step.heading}` : ''}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 24, gap: 18 }}>
        <Text style={{ fontSize: 28, lineHeight: 40, color: C.text, fontWeight: '600' }} accessibilityRole="header">{prettyFractions(step.text)}</Text>
        {times.length ? (
          <View style={{ gap: 8 }}>
            <Text style={T.eyebrow}>Start a timer</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {times.map((t) => <Button key={t.seconds} label={t.label} icon="timer-outline" kind="ghost" onPress={() => start(`step ${i + 1}, ${t.label}`, t.seconds)} />)}
            </View>
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <Text style={T.eyebrow}>Quick timer</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {QUICK.map((m) => <Chip key={m} label={`${m} min`} onPress={() => start(`${m} min`, m * 60)} />)}
          </View>
        </View>
        {timers.length ? (
          <View style={{ gap: 10 }}>
            <Text style={T.eyebrow}>Timers</Text>
            {timers.map((t) => <TimerRow key={t.id} t={t} />)}
          </View>
        ) : null}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 10, padding: S.pad, paddingBottom: insets.bottom + S.pad, borderTopWidth: 1, borderTopColor: C.decoration, backgroundColor: C.page }}>
        <Button label="Back" icon="chevron-back" kind="ghost" disabled={i === 0} onPress={() => setI(Math.max(0, i - 1))} style={{ flex: 1 }} />
        <Button label="Ingredients" icon="list-outline" kind="ghost" onPress={() => setShowIng(true)} style={{ flex: 1.4 }} />
        <Button label={i >= steps.length - 1 ? 'Done' : 'Next'} icon={i >= steps.length - 1 ? 'checkmark' : 'chevron-forward'} onPress={() => (i >= steps.length - 1 ? router.back() : setI(i + 1))} style={{ flex: 1 }} />
      </View>

      <Modal transparent animationType="slide" visible={showIng} onRequestClose={() => setShowIng(false)}>
        <Pressable accessibilityLabel="Close ingredients" style={{ flex: 1, backgroundColor: '#00000066' }} onPress={() => setShowIng(false)} />
        <View style={{ backgroundColor: C.page, maxHeight: '75%', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18 }}>
            <Text style={[T.h2, { marginBottom: 8 }]}>Ingredients</Text>
            {shown.ingredients.map((l, k) =>
              isHeading(l) ? <Text key={k} style={[T.body, { fontWeight: '700', color: C.accent, marginTop: 8 }]}>{headingText(l)}</Text>
                : <Text key={k} style={[T.body, { fontSize: 19, marginVertical: 3 }]}>✦ {prettyFractions(l)}</Text>)}
            <Button label="Close" kind="ghost" onPress={() => setShowIng(false)} style={{ marginTop: 16 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function TimerRow({ t }: { t: Timer }) {
  const { C, T } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const x = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(x); }, []);
  const left = Math.ceil((t.endsAt - now) / 1000);
  return (
    <View style={{ backgroundColor: t.finished ? C.soft : C.surface, borderRadius: 14, borderWidth: t.finished ? 3 : 1.5, borderColor: t.finished ? C.accent : C.border, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name={t.finished ? 'notifications' : 'timer-outline'} size={26} color={t.finished ? C.accent : C.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 26, fontWeight: '700', color: C.text }}>{t.finished ? 'Time is up!' : formatClock(left)}</Text>
          <Text style={T.small} numberOfLines={1}>{t.label}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="+1 min" onPress={() => void timerStore.adjust(t.id, 60)} />
        <Chip label="+5 min" onPress={() => void timerStore.adjust(t.id, 300)} />
        <Chip label={t.finished ? 'Dismiss' : 'Stop'} active onPress={() => void timerStore.stop(t.id)} />
      </View>
    </View>
  );
}
