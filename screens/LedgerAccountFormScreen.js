import React, { useState } from 'react';
import { Text } from '../components/i18nText';
import Toast from 'react-native-toast-message';
import { Screen, Field, Button, Footer, Segmented, SectionTitle, Card, s } from '../components/ui';
import { api } from '../services/api';
import { money, ymd, isYmd } from '../services/format';

/*
  Add someone to the ledger (customer, supplier or anyone), with what is already owed either way (opening balance),
  or change their details.
*/
export default function LedgerAccountFormScreen({ route, navigation }) {
  const editing = route.params?.account || null;
  const [f, setF] = useState({
    name: editing?.name || '', phone: editing?.phone || '', address: editing?.address || '', note: editing?.note || '',
    kind: editing?.kind || 'customer', opening_amount: '', opening_type: 'receive', opening_date: ymd(), opening_note: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const opening = Number(f.opening_amount) || 0;
  const dateOk = isYmd(f.opening_date) && f.opening_date <= ymd();

  const save = async () => {
    setBusy(true);
    try {
      const r = await api.saveLedgerAccount({ ...f, id: editing?.id || 0, opening_amount: editing ? 0 : opening });
      Toast.show({ type: 'success', text1: r.message, text2: r.account.name });
      if (editing) navigation.goBack();
      else navigation.replace('LedgerAccount', { id: r.account.id, name: r.account.name });
    } catch (e) {
      // Same phone already in the ledger: offer to open that person
      const other = e.data?.account_id;
      Toast.show({ type: 'error', text1: 'Could not save', text2: other ? `${e.message} Tap to open.` : e.message, visibilityTime: 6000,
        onPress: other ? () => { Toast.hide(); navigation.replace('LedgerAccount', { id: other }); } : undefined });
      setBusy(false);
    }
  };

  return (
    <Screen title={editing ? 'Change details' : 'Add to ledger'}
      footer={<Footer><Button title={editing ? 'Save' : 'Add to ledger'} onPress={save} loading={busy} disabled={!f.name.trim() || (!editing && opening > 0 && !dateOk)} testID="ledger-account-save" /></Footer>}>
      <Segmented value={f.kind} onChange={set('kind')}
        options={[{ value: 'customer', label: 'Customer' }, { value: 'supplier', label: 'Supplier' }, { value: 'other', label: 'Other' }]} />
      <Field label="Name" value={f.name} onChangeText={set('name')} placeholder="e.g. Ali Khan" testID="ledger-name" />
      <Field label="Phone (optional)" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad"
        hint="Delivery orders on credit with this phone are added here" testID="ledger-phone" />
      <Field label="Address (optional)" value={f.address} onChangeText={set('address')} />
      <Field label="Note (optional)" value={f.note} onChangeText={set('note')} placeholder="e.g. pays every Friday" />

      {!editing && (
        <>
          <SectionTitle>Opening balance (optional)</SectionTitle>
          <Card>
            <Segmented value={f.opening_type} onChange={set('opening_type')}
              options={[{ value: 'receive', label: 'They owe me' }, { value: 'pay', label: 'I owe them' }]} />
            <Field label="Amount" value={f.opening_amount} onChangeText={(v) => set('opening_amount')(v.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad" placeholder="0" testID="ledger-opening" />
            {opening > 0 && (
              <>
                <Field label="As of (YYYY-MM-DD)" value={f.opening_date} onChangeText={set('opening_date')} keyboardType="numbers-and-punctuation" autoCapitalize="none"
                  error={!dateOk ? 'A valid date, not in the future' : ''} />
                <Field label="Note (optional)" value={f.opening_note} onChangeText={set('opening_note')} placeholder="e.g. from the old register" />
                <Text style={s.itemMeta}>
                  {f.opening_type === 'receive' ? `You will receive ${money(opening)} from ${f.name.trim() || 'them'}.` : `You will pay ${money(opening)} to ${f.name.trim() || 'them'}.`}
                </Text>
              </>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}
