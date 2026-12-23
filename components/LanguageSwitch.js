import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { Card } from './ui';
import { colors } from '../theme';
import { lang, saveLanguage } from '../services/i18n';
import { restartForTheme } from '../services/themeMode';
import { confirmAction } from '../services/confirm';

/*
  Language: English or Urdu (اردو), for this device. Urdu turns the layout right-to-left.
  The app restarts to switch (like the light / dark layout). Labels are shown in both languages on purpose,
  so anyone can find their way back.
*/
const OPTIONS = [
  { value: 'en', label: 'English', sub: 'Left to right' },
  { value: 'ur', label: 'اردو', sub: 'دائیں سے بائیں' },
];

export function LanguageSwitch({ compact }) {
  const [busy, setBusy] = useState(false);
  const web = Platform.OS === 'web';

  const pick = async (next) => {
    if (next === lang || busy) return;
    if (!web && !__DEV__) {
      const msg = Platform.OS === 'android'
        ? 'MasterPOS will close to change the language. Open it again.\nزبان بدلنے کے لیے MasterPOS بند ہوگی۔ دوبارہ کھولیں۔'
        : 'Close MasterPOS and open it again to see it.\nدیکھنے کے لیے MasterPOS بند کر کے دوبارہ کھولیں۔';
      if (!(await confirmAction(next === 'ur' ? 'اردو / Urdu' : 'English / انگریزی', msg, 'OK'))) return;
    }
    setBusy(true);
    try {
      await saveLanguage(next);
      if (!restartForTheme()) {
        setBusy(false);
        Toast.show({ type: 'success', text1: 'Close MasterPOS and open it again to see it.' });
      }
    } catch (e) {
      setBusy(false);
      Toast.show({ type: 'error', text1: 'Could not change it', text2: e.message });
    }
  };

  const body = (
    <View style={[st.row, compact && { alignSelf: 'center' }]}>
      {OPTIONS.map((o) => {
        const on = o.value === lang;
        return (
          <TouchableOpacity key={o.value} onPress={() => pick(o.value)} disabled={busy}
            style={[st.opt, compact && st.optCompact, on && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]} testID={`lang-${o.value}`}>
            <Ionicons name={on ? 'checkmark-circle' : 'language-outline'} size={18} color={on ? colors.primary : colors.muted} />
            <View>
              <Text style={[st.label, on && { color: colors.primary }]}>{o.label}</Text>
              {!compact && <Text style={st.sub}>{o.sub}</Text>}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
  if (compact) return body;
  return (
    <Card>
      {body}
      <Text style={st.hint}>{web ? 'The app reloads to switch.' : 'The app restarts to switch.'}</Text>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  opt: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 2, borderColor: colors.border, padding: 12, backgroundColor: colors.surface },
  optCompact: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 18 },
  label: { fontWeight: '800', color: colors.text, fontSize: 15 },
  sub: { color: colors.muted, fontSize: 12, marginTop: 1 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10 },
});
