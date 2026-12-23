import React, { useState } from 'react';
import { View, Modal, TouchableOpacity, KeyboardAvoidingView, Linking, StyleSheet } from 'react-native';
import { Text } from '../components/i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../components/AuthContext';
import { Screen, Card, Button, Field, Segmented, Loading, ErrorBox, Empty, DateRangeBar, SectionTitle, s } from '../components/ui';
import { useLoad } from '../components/useData';
import { api } from '../services/api';
import { confirmAction } from '../services/confirm';
import { money, niceDate, rangeFor, ymd, isYmd } from '../services/format';
import { ledgerStatementHtml, printLedgerHtml, balanceWords } from '../services/ledgerPrint';
import { colors } from '../theme';

/*
  One person's ledger: balance, quick entries (received / to receive / paid / to pay), the statement for any dates
  with a running balance, and print. Entries from credit orders follow their order (tap to open it).
*/
const waNumber = (p) => (p || '').replace(/\D/g, '').replace(/^0/, '92');

// What each entry button does (debit = they owe more; credit = they owe less / the shop owes them)
export const ENTRY_TYPES = {
  received: { label: 'Received', icon: 'arrow-down-circle-outline', hint: 'Money they gave you', tone: 'good' },
  charge: { label: 'To receive', icon: 'add-circle-outline', hint: 'They owe you more (e.g. goods on credit)', tone: 'bad' },
  paid: { label: 'Paid', icon: 'arrow-up-circle-outline', hint: 'Money you gave them', tone: 'bad' },
  bill: { label: 'To pay', icon: 'remove-circle-outline', hint: 'You owe them more (e.g. bought on credit)', tone: 'good' },
  opening_receive: { label: 'Opening: to receive', icon: 'flag-outline', hint: 'They owed you this from before' },
  opening_pay: { label: 'Opening: to pay', icon: 'flag-outline', hint: 'You owed them this from before' },
};
const QUICK = ['received', 'charge', 'paid', 'bill'];

export default function LedgerAccountScreen({ route, navigation }) {
  const { shop } = useAuth();
  const id = route.params?.id;
  const [range, setRange] = useState(rangeFor('all'));
  const [entry, setEntry] = useState(null); // { type } new, or an entry being changed
  const [printing, setPrinting] = useState(false);
  const { data, loading, error, reload, refresh, refreshing, silentReload } = useLoad(
    () => api.ledgerAccount(id, { from: range.from, to: range.to }), [id, range.from, range.to],
  );

  if (loading) return <Screen title={route.params?.name || 'Ledger'}><Loading /></Screen>;
  if (error || !data) return <Screen title={route.params?.name || 'Ledger'}><ErrorBox message={error} onRetry={reload} /></Screen>;
  const a = data.account;
  const bal = a.balance;

  const print = async () => {
    setPrinting(true);
    try { await printLedgerHtml(ledgerStatementHtml(shop, data)); } catch (e) { Toast.show({ type: 'error', text1: 'Could not print', text2: e.message }); }
    finally { setPrinting(false); }
  };
  const remove = async () => {
    if (!(await confirmAction(`Remove ${a.name}?`, 'They are taken off the ledger. Only possible when nothing is owed either way.', 'Remove', true))) return;
    try {
      const r = await api.deleteLedgerAccount(a.id);
      Toast.show({ type: 'success', text1: r.message });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not remove', text2: e.message, visibilityTime: 6000 });
    }
  };
  // Reminder to the customer on WhatsApp
  const remind = () => {
    const msg = `Assalam o Alaikum ${a.name}, your balance with ${shop?.bill_name || shop?.name || 'us'} is ${money(bal)}. Thank you.`;
    Linking.openURL(`https://wa.me/${waNumber(a.phone)}?text=${encodeURIComponent(msg)}`).catch(() => {});
  };

  return (
    <Screen title={a.name} subtitle={[a.phone, a.kind !== 'customer' ? (a.kind === 'supplier' ? 'Supplier' : 'Other') : ''].filter(Boolean).join(' · ')}
      onRefresh={refresh} refreshing={refreshing}
      right={(
        <TouchableOpacity onPress={() => navigation.navigate('LedgerAccountForm', { account: a })} hitSlop={10} testID="ledger-edit">
          <Ionicons name="create-outline" size={22} color={colors.primary} />
        </TouchableOpacity>
      )}>
      <Card style={{ alignItems: 'center', backgroundColor: bal > 0.004 ? colors.successSoft : bal < -0.004 ? colors.dangerSoft : colors.surface }}>
        <Text style={st.balLabel}>{bal > 0.004 ? 'You will receive' : bal < -0.004 ? 'You will pay' : 'Balance'}</Text>
        <Text style={[st.bal, { color: bal > 0.004 ? colors.success : bal < -0.004 ? colors.danger : colors.heading }]} testID="ledger-balance">
          {Math.abs(bal) > 0.004 ? money(Math.abs(bal)) : 'Settled'}
        </Text>
        {!!a.address && <Text style={s.itemMeta}>{a.address}</Text>}
        {!!a.note && <Text style={s.itemMeta}>{a.note}</Text>}
      </Card>

      <View style={st.quick}>
        {QUICK.map((k) => (
          <TouchableOpacity key={k} style={st.qBtn} onPress={() => setEntry({ type: k })} testID={`ledger-add-${k}`}>
            <Ionicons name={ENTRY_TYPES[k].icon} size={22} color={ENTRY_TYPES[k].tone === 'good' ? colors.success : colors.danger} />
            <Text style={st.qText}>{ENTRY_TYPES[k].label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
        <Button small variant="ghost" icon="print-outline" title={printing ? 'Printing…' : 'Print statement'} onPress={print} disabled={printing} style={{ flex: 1 }} testID="ledger-print-statement" />
        {!!a.phone && <Button small variant="ghost" icon="call-outline" title="Call" onPress={() => Linking.openURL(`tel:${a.phone}`)} style={{ flex: 1 }} />}
        {!!a.phone && bal > 0.004 && <Button small variant="ghost" icon="logo-whatsapp" title="Remind" onPress={remind} style={{ flex: 1 }} />}
      </View>

      <SectionTitle>Statement</SectionTitle>
      <DateRangeBar value={range} onChange={setRange} />
      <Card>
        <View style={st.sumRow}>
          <Sum label="Opening" value={balanceWords(data.opening)} />
          <Sum label="To receive +" value={money(data.debits)} />
          <Sum label="Received −" value={money(data.credits)} />
          <Sum label="Closing" value={balanceWords(data.closing)} bold />
        </View>
      </Card>
      {!data.entries.length ? <Empty icon="receipt-outline" text="No entries for these dates" /> : (
        <Card style={{ paddingVertical: 4 }}>
          {data.entries.slice().reverse().map((e, i) => (
            <TouchableOpacity key={e.id} style={[st.row, i > 0 && st.rowLine]} testID={`ledger-entry-${e.id}`}
              onPress={() => (e.editable ? setEntry(e) : e.order_id ? navigation.navigate('AdminOrderDetail', { id: e.order_id }) : null)}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{e.label}{e.order_no ? ` · ${e.order_no}` : ''}</Text>
                {!!e.note && <Text style={s.itemMeta} numberOfLines={2}>{e.note}</Text>}
                <Text style={st.rowMeta}>{niceDate(e.date, false)}{e.by ? ` · ${e.by}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[st.amt, { color: e.debit ? colors.danger : colors.success }]}>{e.debit ? `+${money(e.debit)}` : `−${money(e.credit)}`}</Text>
                <Text style={st.rowMeta}>{balanceWords(e.balance)}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </Card>
      )}
      <Text style={[s.itemMeta, { textAlign: 'center', marginTop: 4 }]}>+ they owe you more · − they owe less (or you owe them)</Text>
      <Button variant="outline" icon="trash-outline" title="Remove from ledger" onPress={remove} style={{ marginTop: 18, borderColor: colors.danger }} />

      {!!entry && (
        <EntryForm account={a} entry={entry} onClose={() => setEntry(null)}
          onSaved={() => { setEntry(null); silentReload(); }} />
      )}
    </Screen>
  );
}

function Sum({ label, value, bold }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Text style={s.itemMeta}>{label}</Text>
      <Text style={{ color: colors.heading, fontWeight: bold ? '900' : '700', fontSize: bold ? 15 : 14 }}>{value}</Text>
    </View>
  );
}

// Add or change one entry
function EntryForm({ account, entry, onClose, onSaved }) {
  const editing = !!entry.id;
  // An opening entry keeps its side; others: the side the button / entry has
  const startType = editing ? (entry.type === 'opening' ? (entry.debit ? 'opening_receive' : 'opening_pay') : entry.type) : entry.type;
  const [type, setType] = useState(startType);
  const [amount, setAmount] = useState(editing ? String(entry.debit || entry.credit) : '');
  const [date, setDate] = useState(editing ? entry.date : ymd());
  const [note, setNote] = useState(editing ? entry.note : '');
  const [busy, setBusy] = useState(false);
  const opening = type.startsWith('opening_');
  const n = Number(amount) || 0;
  const dateOk = isYmd(date) && date <= ymd();

  const save = async () => {
    setBusy(true);
    try {
      await api.saveLedgerEntry({ id: entry.id || 0, account_id: account.id, type, amount: n, date, note });
      Toast.show({ type: 'success', text1: `${ENTRY_TYPES[type].label}: ${money(n)}`, text2: account.name });
      onSaved();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not save', text2: e.message });
      setBusy(false);
    }
  };
  const del = async () => {
    if (!(await confirmAction('Delete this entry?', `${ENTRY_TYPES[type].label} · ${money(n)}`, 'Delete', true))) return;
    setBusy(true);
    try { await api.deleteLedgerEntry(entry.id); onSaved(); } catch (e) { Toast.show({ type: 'error', text1: 'Could not delete', text2: e.message }); setBusy(false); }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={s.modalBack}>
        <View style={[s.sheet, { maxWidth: 560, width: '100%', alignSelf: 'center' }]} testID="ledger-entry-form">
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>{editing ? 'Change entry' : account.name}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 16 }}>Close</Text></TouchableOpacity>
          </View>
          {opening ? (
            <Segmented value={type} onChange={setType} options={[{ value: 'opening_receive', label: 'Opening: to receive' }, { value: 'opening_pay', label: 'Opening: to pay' }]} />
          ) : (
            <>
              <Segmented value={type} onChange={setType} options={[{ value: 'received', label: 'Received' }, { value: 'charge', label: 'To receive' }]} />
              <Segmented value={type} onChange={setType} options={[{ value: 'paid', label: 'Paid' }, { value: 'bill', label: 'To pay' }]} />
            </>
          )}
          <Text style={[s.itemMeta, { marginBottom: 10 }]}>{ENTRY_TYPES[type].hint}</Text>
          <Field label="Amount" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="0" autoFocus testID="ledger-amount" />
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" autoCapitalize="none"
            error={date && !dateOk ? 'A valid date, not in the future' : ''} />
          <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. cash, bank transfer, for last week's orders" />
          <Button title={editing ? 'Save' : `Save · ${money(n)}`} onPress={save} loading={busy} disabled={n <= 0 || !dateOk} testID="ledger-entry-save" />
          {editing && <Button variant="outline" icon="trash-outline" title="Delete entry" onPress={del} disabled={busy} style={{ marginTop: 8, borderColor: colors.danger }} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  balLabel: { color: colors.muted, fontWeight: '700' },
  bal: { fontSize: 30, fontWeight: '900', marginVertical: 2 },
  quick: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  qBtn: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  qText: { color: colors.text, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  sumRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 10, alignItems: 'center' },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  rowTitle: { color: colors.heading, fontWeight: '800', fontSize: 14 },
  rowMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  amt: { fontWeight: '900', fontSize: 15 },
});
