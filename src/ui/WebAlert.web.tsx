import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, View, type AlertButton } from 'react-native';
import { Button } from './components';
import { Text } from './Text';
import { useTheme } from './theme';

type Pending = { title: string; message?: string; buttons: AlertButton[] };
let show: ((p: Pending) => void) | null = null;

/** React Native's Alert.alert does nothing in the browser, so replace it with our own pop-up box. */
export function installWebAlert(): void {
  Alert.alert = (title: string, message?: string | null, buttons?: AlertButton[]) => {
    const b = buttons?.length ? buttons : [{ text: 'OK' }];
    if (show) show({ title, message: message ?? undefined, buttons: b });
    else globalThis.alert([title, message].filter(Boolean).join('\n\n'));
  };
}

export function WebAlertHost(): React.ReactElement | null {
  const { C, T } = useTheme();
  const [p, setP] = useState<Pending | null>(null);
  useEffect(() => { show = setP; return () => { show = null; }; }, []);
  if (!p) return null;
  const close = (b?: AlertButton) => { setP(null); setTimeout(() => b?.onPress?.(), 0); };
  const cancel = p.buttons.find((b) => b.style === 'cancel');
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => close(cancel)}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: '#00000077', alignItems: 'center', justifyContent: 'center', padding: 24 }} onPress={() => close(cancel)}>
        <Pressable accessible={false} style={{ backgroundColor: C.page, borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, gap: 10 }}>
          <Text style={T.h2}>{p.title}</Text>
          {p.message ? <Text style={T.body}>{p.message}</Text> : null}
          <View style={{ gap: 8, marginTop: 6 }}>
            {p.buttons.map((b, i) => (
              <Button key={i} label={b.text ?? 'OK'} kind={b.style === 'destructive' ? 'danger' : b.style === 'cancel' ? 'ghost' : i === p.buttons.length - 1 || p.buttons.length === 1 ? 'primary' : 'ghost'} onPress={() => close(b)} />
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
