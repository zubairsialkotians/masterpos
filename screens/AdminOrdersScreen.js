import React, { useEffect, useState } from 'react';
import { View, useWindowDimensions, StyleSheet } from 'react-native';
import { Text } from '../components/i18nText';
import { Ionicons } from '@expo/vector-icons';
import { Screen, ChipRow, Chip, SearchBar, ListItem, Loading, ErrorBox, Empty, LoadMore, BranchFilter, SellerFilter, DateRangeBar, Fab, HeaderButton } from '../components/ui';
import { StatusBadge } from '../components/orders';
import { usePaged } from '../components/useData';
import { useAuth } from '../components/AuthContext';
import { api } from '../services/api';
import { money, niceDate, rangeFor } from '../services/format';
import { SPLIT_MIN_WIDTH } from '../components/CartPanel';
import { OrderDetail } from './AdminOrderDetailScreen';
import { colors } from '../theme';

const REFRESH_MS = 60000; // the list (and the open order) refresh once a minute
// Wide screens: the open order on the right, like the cart / checkout on the shop screen
const detailWidth = (width) => Math.min(540, Math.max(360, Math.round(width * 0.42)));

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'New' },
  { value: 'active', label: 'In progress' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

// Cashier's home too: the orders they took, with "New order"
export default function AdminOrdersScreen({ navigation, route }) {
  const { isOwner, isCashier, shop } = useAuth();
  // Shop settings → "Cashiers see all orders": then a cashier sees the branch's orders, else only their own
  const mineOnly = isCashier && !shop?.cashier_all_orders;
  const tabs = mineOnly ? TABS.filter((t) => t.value !== 'pending') : TABS;
  // All orders by default (the home screen's New / In progress shortcuts open those tabs)
  const [status, setStatus] = useState(route.params?.status ?? '');
  const [takenBy, setTakenBy] = useState('');
  const [branchId, setBranchId] = useState(0);
  const [range, setRange] = useState(rangeFor('all'));
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const customerId = route.params?.customerId || 0;
  const { width } = useWindowDimensions();
  const split = width >= SPLIT_MIN_WIDTH;
  const sideW = split ? detailWidth(width) : 0;
  const [openId, setOpenId] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  useEffect(() => { if (route.params?.status !== undefined) setStatus(route.params.status); }, [route.params?.status]);

  const p = usePaged(
    (page) => api.adminOrders({ page, status, branch_id: branchId, search: q, from: range.from, to: range.to, customer_id: customerId, taken_by: takenBy }),
    'orders', [status, branchId, q, range.from, range.to, customerId, takenBy],
  );
  useEffect(() => {
    const t = setInterval(() => { p.silentReload(); setTick((n) => n + 1); }, REFRESH_MS);
    return () => clearInterval(t);
  }, [status, branchId, q, range.from, range.to, takenBy]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = p.meta.counts || {};
  const count = (v) => (v === 'active' ? ['confirmed', 'ready_for_delivery', 'out_for_delivery', 'ready'].reduce((a, k) => a + (counts[k] || 0), 0)
    : v === '' ? Object.values(counts).reduce((a, n) => a + n, 0) : counts[v] || 0);

  return (
    <View style={st.row}>
    <View style={{ flex: 1 }}>
    <Screen title={route.params?.customerName ? `Orders · ${route.params.customerName}` : mineOnly ? 'My orders' : 'Orders'}
      back={!isCashier}
      right={isCashier ? <HeaderButton icon="person-circle-outline" onPress={() => navigation.navigate('Account')} /> : <BranchFilter value={branchId} onChange={setBranchId} />}
      onRefresh={p.refresh} refreshing={p.refreshing}>
      <ChipRow>
        {tabs.map((t) => <Chip key={t.value} label={`${t.label} ${count(t.value)}`} active={status === t.value} onPress={() => setStatus(t.value)} />)}
      </ChipRow>
      <SearchBar value={search} onChangeText={setSearch} placeholder="Order no, name or phone" />
      <DateRangeBar value={range} onChange={setRange} presets={['all', 'today', 'yesterday', 'week', 'month']} />
      {!isCashier && <SellerFilter value={takenBy} onChange={setTakenBy} style={{ alignSelf: 'flex-start', marginBottom: 10 }} />}

      {p.loading ? <Loading /> : p.error ? <ErrorBox message={p.error} onRetry={p.reload} /> : !p.items.length ? (
        <Empty icon="receipt-outline" text="No orders here" />
      ) : p.items.map((o) => (
        <ListItem
          key={o.id}
          title={`${o.order_no} · ${o.name}`}
          badge={<StatusBadge status={o.status} />}
          subtitle={`${niceDate(o.created_at)} · ${o.item_count} item${o.item_count === 1 ? '' : 's'} · ${o.fulfilment === 'pickup' ? 'Pickup' : 'Delivery'}`}
          meta={[o.phone, isOwner ? o.branch_name : null, !mineOnly && o.created_by_name ? `By ${o.created_by_name}` : null, o.discount > 0 ? `Discount ${money(o.discount)}` : null, o.rider_name ? `Rider: ${o.rider_name}` : null, o.payment_method && o.payment_method !== 'cod'
            ? `${o.payment_name}: ${{ awaiting: 'no screenshot yet', submitted: 'screenshot to check', verified: 'paid', rejected: 'not accepted' }[o.payment_status] || ''}`
            : null].filter(Boolean).join(' · ')}
          right={money(o.total)}
          active={split && openId === o.id}
          onPress={() => (split ? setOpenId(o.id) : navigation.navigate('AdminOrderDetail', { id: o.id }))}
        />
      ))}
      <LoadMore hasMore={p.hasMore} loading={p.loadingMore} onPress={p.loadMore} />
      <Text style={{ height: 60 }} />
    </Screen>
    {!route.params?.customerId && <Fab label="New order" onPress={() => navigation.navigate('Home')} />}
    </View>
    {split && (
      <View style={[st.side, { width: sideW }]}>
        {openId ? (
          <OrderDetail key={openId} id={openId} tick={tick} onClose={() => setOpenId(0)} onChanged={p.silentReload} />
        ) : (
          <View style={st.empty}>
            <Ionicons name="receipt-outline" size={44} color={colors.faint} />
            <Text style={st.emptyText}>Tap an order to see it here</Text>
          </View>
        )}
      </View>
    )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  side: { borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.background },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyText: { color: colors.muted, fontWeight: '700', fontSize: 15, textAlign: 'center' },
});
