import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { Card } from './ui';
import { colors, themeMode } from '../theme';
import { saveThemeMode, restartForTheme } from '../services/themeMode';
import { confirmAction } from '../services/confirm';

/*
  Settings → Layout: light or dark, for this device (each phone / computer keeps its own choice).
  The app restarts to load the new colours.
*/
const OPTIONS = [
  { value: 'light', label: 'Light', icon: 'sunny-outline', bg: '#f2f8f3', card: '#ffffff', line: '#13261b' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline', bg: '#0c100e', card: '#161c19', line: '#eaf1ed' },
];

export function LayoutSwitch() {
  const [busy, setBusy] = useState(false);
  const web = Platform.OS === 'web';

  const pick = async (mode) => {
    if (mode === themeMode || busy) return;
    const native = !web && !__DEV__;
    if (native) {
      const msg = Platform.OS === 'android'
        ? 'MasterPOS will close to change the layout. Open it again to see the new look.'
        : 'Close MasterPOS and open it again to see the new look.';
      if (!(await confirmAction(`Use the ${mode} layout?`, msg, Platform.OS === 'android' ? 'Close and switch' : 'Switch'))) return;
    }
    setBusy(true);
    try {
      await saveThemeMode(mode);
      if (!restartForTheme()) {
        setBusy(false);
        Toast.show({ type: 'success', text1: `${mode === 'dark' ? 'Dark' : 'Light'} layout saved`, text2: 'Close MasterPOS and open it again to see it.', visibilityTime: 5000 });
      }
    } catch (e) {
      setBusy(false);
      Toast.show({ type: 'error', text1: 'Could not change the layout', text2: e.message });
    }
  };

  return (
    <Card>
      <View style={st.row}>
        {OPTIONS.map((o) => {
          const on = o.value === themeMode;
          return (
            <TouchableOpacity key={o.value} onPress={() => pick(o.value)} disabled={busy}
              style={[st.opt, on && { borderColor: colors.primary }]} testID={`layout-${o.value}`}>
              {/* small preview of the layout */}
              <View style={[st.preview, { backgroundColor: o.bg }]}>
                <View style={[st.bar, { backgroundColor: colors.brand }]} />
                <View style={[st.mini, { backgroundColor: o.card }]}>
                  <View style={[st.line, { backgroundColor: o.line, width: '70%' }]} />
                  <View style={[st.line, { backgroundColor: o.line, width: '45%', opacity: 0.5 }]} />
                </View>
              </View>
              <View style={st.labelRow}>
                <Ionicons name={on ? 'checkmark-circle' : o.icon} size={18} color={on ? colors.primary : colors.muted} />
                <Text style={[st.label, on && { color: colors.primary }]}>{o.label}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={st.hint}>
        For this {web ? 'computer' : 'phone'} only. {web ? 'The app reloads to switch.' : 'The app restarts to switch.'}
      </Text>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  opt: { flex: 1, borderRadius: 14, borderWidth: 2, borderColor: colors.border, padding: 8, backgroundColor: colors.surface },
  preview: { height: 70, borderRadius: 10, overflow: 'hidden', padding: 6, gap: 6, borderWidth: 1, borderColor: 'rgba(127,127,127,0.25)' },
  bar: { height: 12, borderRadius: 4 },
  mini: { flex: 1, borderRadius: 6, padding: 6, gap: 5 },
  line: { height: 5, borderRadius: 3 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8 },
  label: { fontWeight: '800', color: colors.text, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10 },
});
