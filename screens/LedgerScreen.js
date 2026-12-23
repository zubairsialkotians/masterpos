import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Text } from '../components/i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../components/AuthContext';
import { Screen, Fab, ListItem, Loading, Empty, ErrorBox, DateRangeBar, LoadMore, Stat, StatGrid, SearchBar, Chip, ChipRow } from '../components/ui';
import { usePaged } from '../components/useData';
import { api } from '../services/api';
import { money, niceDate, rangeFor, rangeLabel } from '../services/format';
import { ledgerListHtml, printLedgerHtml, balanceWords } from '../services/ledgerPrint';
import { colors } from '../theme';

/*
  Ledger (khata): everyone the shop gets money from or owes money to, with their balance.
  Delivery orders on credit add to the customer's balance automatically (by phone).
  Filter by name / phone, who is owing, kind, and dates (opening, + / −, closing for the period). Print the list.
*/
const BALANCES = [['all', 'All'], ['receive', 'To receive'], ['pay', 'To pay'], ['settled', 'Settled']];
const KINDS = [['', 'Everyone'], ['customer', 'Customers'], ['supplier', 'Suppliers'], ['other', 'Others']];
const SORTS = [['name', 'A–Z'], ['balance', 'Biggest balance'], ['recent', 'Recent']];

export default function LedgerScreen({ navigation }) {
  const { shop } = useAuth();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [balance, setBalance] = useState('all');
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState('name');
  const [range, setRange] = useState(rangeFor('all'));
  const [printing, setPrinting] = useState(false);
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const params = { search: q, balance, kind, sort, from: range.from, to: range.to };
  // (Coming back from an account or the form reloads the list: usePaged does that on focus)
  const p = usePaged((page) => api.ledger({ ...params, page }), 'accounts', [q, balance, kind, sort, range.from, range.to]);

  const t = p.meta.totals || {};
  const dated = !!(range.from || range.to);

  const print = async () => {
    setPrinting(true);
    try {
      const r = await api.ledger({ ...params, page: 1, per_page: 1000 });
      const filterText = [
        balance !== 'all' && BALANCES.find((b) => b[0] === balance)[1],
        kind && KINDS.find((k) => k[0] === kind)[1],
        q && `“${q}”`,
      ].filter(Boolean).join(' · ');
      await printLedgerHtml(ledgerListHtml(shop, { accounts: r.accounts, totals: r.totals, from: r.from, to: r.to, filterText }));
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not print', text2: e.message });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <>
      <Screen title="Ledger" subtitle="Customer credit and khata" onRefresh={p.refresh} refreshing={p.refreshing}
        right={(
          <TouchableOpacity onPress={print} disabled={printing} hitSlop={10} testID="ledger-print" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="print-outline" size={20} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '800' }}>{printing ? 'Printing…' : 'Print'}</Text>
          </TouchableOpacity>
        )}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name or phone" testID="ledger-search" />
        <ChipRow>{BALANCES.map(([k, l]) => <Chip key={k} label={l} active={balance === k} onPress={() => setBalance(k)} />)}</ChipRow>
        <ChipRow>{KINDS.map(([k, l]) => <Chip key={k || 'all'} label={l} active={kind === k} onPress={() => setKind(k)} />)}</ChipRow>
        <DateRangeBar value={range} onChange={setRange} />
        <ChipRow>{SORTS.map(([k, l]) => <Chip key={k} icon={sort === k ? 'swap-vertical' : undefined} label={l} active={sort === k} onPress={() => setSort(k)} />)}</ChipRow>

        {p.loading ? <Loading /> : p.error ? <ErrorBox message={p.error} onRetry={p.reload} /> : (
          <>
            <StatGrid>
              <Stat label={`To receive · ${t.receive_count || 0}`} value={money(t.to_receive || 0)} tone="good" onPress={() => setBalance('receive')} />
              <Stat label={`To pay · ${t.pay_count || 0}`} value={money(t.to_pay || 0)} tone="bad" onPress={() => setBalance('pay')} />
              <Stat label={`Net · ${t.accounts || 0} accounts`} value={balanceWords(t.net || 0)} tone={t.net > 0 ? 'good' : t.net < 0 ? 'bad' : 'default'} />
              {dated && <Stat label={`${rangeLabel(range)}: + / −`} value={`${money(t.debits || 0)} / ${money(t.credits || 0)}`} />}
            </StatGrid>
            {!p.items.length ? (
              <Empty icon="book-outline" text={q || balance !== 'all' || kind ? 'No one matches these filters' : 'No one in the ledger yet. Delivery orders on credit add customers here, or tap “Add person”.'} />
            ) : p.items.map((a) => (
              <ListItem key={a.id} icon={a.kind === 'supplier' ? 'cube-outline' : a.kind === 'other' ? 'person-outline' : 'person-circle-outline'}
                title={a.name}
                subtitle={[a.phone, a.kind !== 'customer' ? (a.kind === 'supplier' ? 'Supplier' : 'Other') : ''].filter(Boolean).join(' · ')}
                meta={dated
                  ? `Opening ${money(a.opening)} · +${money(a.debits)} · −${money(a.credits)}`
                  : a.last_date ? `Last entry ${niceDate(a.last_date, false)}` : 'No entries yet'}
                right={Math.abs(a.balance) > 0.004 ? money(Math.abs(a.balance)) : 'Settled'}
                rightSub={a.balance > 0.004 ? 'to receive' : a.balance < -0.004 ? 'to pay' : ''}
                rightTone={a.balance > 0.004 ? 'good' : a.balance < -0.004 ? 'bad' : undefined}
                onPress={() => navigation.navigate('LedgerAccount', { id: a.id, name: a.name })} />
            ))}
            <LoadMore hasMore={p.hasMore} loading={p.loadingMore} onPress={p.loadMore} />
            <View style={{ height: 70 }} />
          </>
        )}
      </Screen>
      <Fab label="Add person" onPress={() => navigation.navigate('LedgerAccountForm', {})} />
    </>
  );
}
