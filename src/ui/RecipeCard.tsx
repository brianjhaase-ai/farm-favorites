import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Pinstripe } from './Pinstripe';
import { headingText, isHeading, prettyFractions, splitLabel } from '@/lib/format';
import type { Recipe } from '@/lib/types';
import { Text } from './Text';
import { useTheme } from './theme';

/** The recipe card: cream paper, forest headings, large readable type. Also what gets captured as the shared image. */
export type CardHandle = React.ComponentRef<typeof View>;
export const RecipeCard = forwardRef<CardHandle, { recipe: Recipe; onIngredientPress?: (line: string) => void; handwriting?: { uri: string; aspect: number; onLoad: () => void } }>(function RecipeCard({ recipe: r, onIngredientPress, handwriting }, ref) {
  const { C, T } = useTheme();
  const meta = [r.category, r.servings && `Serves ${r.servings}`, r.prepTime && `Prep ${r.prepTime}`, r.cookTime && `Cook ${r.cookTime}`].filter(Boolean) as string[];
  let n = 0;
  return (
    <View ref={ref} collapsable={false} style={{ backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.decoration, overflow: 'hidden' }}>
      <Pinstripe />
      <View style={{ padding: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Ionicons name="heart" size={16} color={C.accent} />
        <Text style={T.eyebrow}>Family Favorite</Text>
      </View>
      <Text style={T.title} accessibilityRole="header">{r.title || 'Untitled recipe'}</Text>
      {r.description ? <Text style={[T.body, { fontStyle: 'italic', color: C.textSecondary, marginTop: 6 }]}>{r.description}</Text> : null}
      {meta.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.decoration }}>
          {meta.map((m) => (
            <Text key={m} style={{ color: C.accent, fontWeight: '600', fontSize: 14, backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 99, overflow: 'hidden' }}>{m}</Text>
          ))}
        </View>
      ) : null}
      {r.ingredients.length ? <Text style={[T.eyebrow, { marginTop: 20, marginBottom: 8 }]}>Ingredients</Text> : null}
      {r.ingredients.map((l, i) =>
        isHeading(l) ? (
          <Text key={i} style={[T.body, { fontWeight: '700', color: C.accent, marginTop: 8 }]}>{headingText(l)}</Text>
        ) : (
          <Pressable
            key={i}
            disabled={!onIngredientPress}
            accessibilityRole={onIngredientPress ? 'button' : undefined}
            accessibilityLabel={onIngredientPress ? `${prettyFractions(l)}. Tap for substitutes.` : undefined}
            onPress={() => onIngredientPress?.(l)}
            style={{ flexDirection: 'row', gap: 10, marginVertical: 2, minHeight: onIngredientPress ? 44 : undefined, alignItems: 'center' }}
          >
            <Text importantForAccessibility="no" style={[T.body, { color: C.textSecondary }]}>✦</Text>
            <Text style={[T.body, { flex: 1 }]}>{prettyFractions(l)}</Text>
          </Pressable>
        ),
      )}
      {r.steps.length ? <Text style={[T.eyebrow, { marginTop: 20, marginBottom: 8 }]}>Directions</Text> : null}
      {r.steps.map((l, i) =>
        isHeading(l) ? (
          <Text key={i} style={[T.body, { fontWeight: '700', color: C.accent, marginTop: 8 }]}>{headingText(l)}</Text>
        ) : (
          <View key={i} accessible accessibilityLabel={`Step ${n + 1}. ${prettyFractions(l)}`} style={{ flexDirection: 'row', gap: 12, marginVertical: 5 }}>
            <Text style={{ color: C.accent, fontFamily: 'Lora_700Bold', fontSize: 22, width: 24, lineHeight: 26 }}>{++n}</Text>
            <Text style={[T.body, { flex: 1 }]}>{prettyFractions(l)}</Text>
          </View>
        ),
      )}
      {(r.variations ?? []).map((v, vi) => (
        <View key={vi} style={{ marginTop: 20, backgroundColor: C.soft, borderRadius: 12, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <Ionicons name="color-wand-outline" size={16} color={C.accent} />
            <Text style={[T.eyebrow, { flex: 1 }]}>Variation</Text>
          </View>
          <Text style={[T.h2, { fontSize: 22, marginBottom: 6 }]}>{v.title}</Text>
          {v.lines.map((l, li) => {
            const sp = splitLabel(l);
            return (
              <View key={li} style={{ flexDirection: 'row', gap: 10, marginVertical: 3 }}>
                <Text style={[T.body, { color: C.textSecondary }]}>✦</Text>
                <Text style={[T.body, { flex: 1 }]}>
                  {sp ? <Text style={{ fontWeight: '700', color: C.accent }}>{sp.label}: </Text> : null}
                  {prettyFractions(sp ? sp.rest : l)}
                </Text>
              </View>
            );
          })}
        </View>
      ))}
      {r.notes ? (
        <View style={{ backgroundColor: C.soft, borderLeftWidth: 4, borderLeftColor: C.textSecondary, borderRadius: 8, padding: 12, marginTop: 20 }}>
          <Text style={[T.eyebrow, { marginBottom: 4 }]}>Notes</Text>
          <Text style={T.body}>{r.notes}</Text>
        </View>
      ) : null}
      {r.source ? <Text style={[T.small, { marginTop: 16 }]}>From {r.source}</Text> : null}
      {handwriting ? (
        <View style={{ marginTop: 20 }}>
          <Text style={[T.eyebrow, { marginBottom: 6 }]}>Original handwriting</Text>
          <Image source={{ uri: handwriting.uri }} onLoad={handwriting.onLoad} onError={handwriting.onLoad} style={{ width: '100%', aspectRatio: 1 / handwriting.aspect, borderRadius: 8, borderWidth: 1, borderColor: C.decoration }} resizeMode="contain" />
        </View>
      ) : null}
      </View>
    </View>
  );
});
