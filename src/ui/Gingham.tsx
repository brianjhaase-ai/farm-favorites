import React from 'react';
import { View } from 'react-native';

const RED = '#a63d2f';
const PINK = '#e3b2a8';
const WHITE = '#fffdf8';
const CELL = 8;

/** A strip of red gingham, the classic picnic-blanket check. Purely decorative. */
export function Gingham({ height = 3, style }: { height?: number; style?: object }) {
  const cols = 60; // wider than any phone; clipped by overflow
  const rows = Array.from({ length: height }, (_, r) => r);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[{ height: height * CELL, overflow: 'hidden' }, style]}>
      {rows.map((r) => (
        <View key={r} style={{ flexDirection: 'row', height: CELL }}>
          {Array.from({ length: cols }, (_, c) => {
            const a = (r + c) % 2 === 0;
            const bg = r % 2 === 0 ? (a ? RED : PINK) : a ? PINK : WHITE;
            return <View key={c} style={{ width: CELL, height: CELL, backgroundColor: bg }} />;
          })}
        </View>
      ))}
    </View>
  );
}
