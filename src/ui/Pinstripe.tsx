import React from 'react';
import { View } from 'react-native';
import { useTheme } from './theme';

/** Two hairlines in the quiet decoration colour: the only trim left, used at the top of a screen or card. */
export function Pinstripe({ style }: { style?: object }) {
  const { C } = useTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[{ height: 8, justifyContent: 'space-between' }, style]}>
      <View style={{ height: 1.5, backgroundColor: C.decoration }} />
      <View style={{ height: 1.5, backgroundColor: C.decoration }} />
    </View>
  );
}
