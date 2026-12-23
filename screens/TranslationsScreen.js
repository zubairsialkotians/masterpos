import React, { useEffect, useMemo, useState } from 'react';
import { View, FlatList, TouchableOpacity, Text as PlainText, TextInput as PlainInput, StyleSheet } from 'react-native';
import { Text } from '../components/i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { Screen, Footer, Button, SearchBar, Chip, ChipRow, Loading, ErrorBox, s } from '../components/ui';
import { api } from '../services/api';
import { defaults, setCustomWords, lang } from '../services/i18n';
import { confirmAction } from '../services/confirm';
import { colors } from '../theme';

/*
  Owner: every English word / sentence of the app with its Urdu. Change any Urdu and save: it is kept on the
  server for this shop and every phone and computer of the shop uses it (after the app next loads it).
  Empty = the app's own Urdu. {0} {1}… are numbers / names filled in by the app: keep them in the Urdu.
  The English column is shown as it is (never translated).
*/
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'changed', label: 'Changed by you' },
  { value: 'unsaved', label: 'Not saved yet' },
];

export default function TranslationsScreen({ navigation }) {
  const [custom, setCustom] = useState(null); // saved on the server
  const [error, setError] = useState('');
  const [edits, setEdits] = useState({}); // en → typed Urdu (not saved yet)
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError('');
    api.translations()
      .then((r) => setCustom(r.words && typeof r.words === 'object' ? r.words : {}))
      .catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const words = useMemo(() => {
    const keys = new Set([...Object.keys(defaults), ...Object.keys(custom || {})]);
    return [...keys].sort((a, b) => a.localeCompare(b));
  }, [custom]);

  const current = (en) => (en in edits ? edits[en] : (custom?.[en] ?? defaults[en] ?? ''));
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return words.filter((en) => {
      if (filter === 'changed' && !(custom && custom[en])) return false;
      if (filter === 'unsaved' && !(en in edits)) return false;
      if (!term) return true;
      return en.toLowerCase().includes(term) || current(en).toLowerCase().includes(term);
    });
  }, [words, q, filter, edits, custom]); // eslint-disable-line react-hooks/exhaustive-deps

  const changes = Object.keys(edits).length;

  const save = async () => {
    // Same as the app's own Urdu → '' (the server forgets the change)
    const out = {};
    Object.entries(edits).forEach(([en, v]) => { const val = String(v).trim(); out[en] = val === (defaults[en] || '') ? '' : val; });
    setBusy(true);
    try {
      const r = await api.saveTranslations(out);
      const saved = r.words && typeof r.words === 'object' ? r.words : {};
      setCustom(saved);
      setEdits({});
      setCustomWords(saved); // this device at once
      Toast.show({ type: 'success', text1: r.message || 'Translations saved.', text2: lang === 'ur' ? undefined : 'Switch the language to Urdu (Shop settings) to see them.' });
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not save', text2: e.message });
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (changes && !(await confirmAction('Discard', `${changes} not saved`, 'Discard', true))) return;
    navigation.goBack();
  };

  if (!custom) return <Screen title="Translations (Urdu)">{error ? <ErrorBox message={error} onRetry={load} /> : <Loading />}</Screen>;

  return (
    <Screen title="Translations (Urdu)" subtitle={`${words.length} · ${Object.keys(custom).length} ${'Changed by you'}`} scroll={false} onBack={leave}
      footer={(
        <Footer>
          <Button title={changes ? `Save changes (${changes})` : 'Save changes'} icon="checkmark-circle-outline" onPress={save} loading={busy} disabled={!changes} testID="tr-save" />
        </Footer>
      )}>
      <Text style={[s.itemMeta, { marginTop: 0, marginBottom: 8 }]}>
        Change the Urdu of any word in the app, for every phone and computer of this shop.
      </Text>
      <SearchBar value={q} onChangeText={setQ} placeholder="Search" />
      <ChipRow>
        {FILTERS.map((f) => <Chip key={f.value} label={f.label} active={filter === f.value} onPress={() => setFilter(f.value)} />)}
      </ChipRow>
      <FlatList
        data={list}
        keyExtractor={(en) => en}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        windowSize={9}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={<Text style={[s.itemMeta, { textAlign: 'center', paddingVertical: 30 }]}>No matches</Text>}
        renderItem={({ item: en }) => {
          const value = current(en);
          const changed = !!(custom && custom[en]);
          const unsaved = en in edits;
          return (
            <View style={[st.row, unsaved && { borderColor: colors.warning }]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                {/* English as written in the app (never translated) */}
                <PlainText style={st.en} selectable>{en}</PlainText>
                {(changed || unsaved) && (
                  <TouchableOpacity hitSlop={8} onPress={() => setEdits((x) => ({ ...x, [en]: defaults[en] || '' }))} testID={`tr-reset-${en}`}>
                    <Ionicons name="refresh" size={16} color={colors.primary} />
                  </TouchableOpacity>
                )}
              </View>
              <PlainInput
                value={value}
                onChangeText={(v) => setEdits((x) => ({ ...x, [en]: v }))}
                style={st.ur}
                multiline
                placeholder={defaults[en] || 'اردو'}
                placeholderTextColor={colors.faint}
              />
              {changed && !unsaved && <PlainText style={st.tag}>✓</PlainText>}
            </View>
          );
        }}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 10, marginBottom: 8 },
  en: { flex: 1, color: colors.muted, fontSize: 13, writingDirection: 'ltr', textAlign: 'left' },
  ur: {
    marginTop: 6, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inputBg || colors.background,
    paddingHorizontal: 10, paddingVertical: 8, fontSize: 17, color: colors.text, textAlign: 'right', writingDirection: 'rtl',
  },
  tag: { position: 'absolute', top: 8, right: 10, color: colors.success, fontWeight: '800' },
});
