import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, Linking, KeyboardAvoidingView } from 'react-native';
import { Text } from '../components/i18nText';
import Toast from 'react-native-toast-message';
import { useNavigation } from '@react-navigation/native';
import { Screen, Card, KV, Loading, ErrorBox, SectionTitle, Button, Footer, Field, SelectField, s } from '../components/ui';
import { OrderItems, OrderTotals, StatusBadge } from '../components/orders';
import { PaymentCard } from '../components/payments';
import { ReviewView } from '../components/reviews';
import { useTeamActions } from '../components/team';
import { PrintBillButton } from '../components/PrintBill';
import { useLoad } from '../components/useData';
import { useAuth } from '../components/AuthContext';
import { LocationMap } from '../components/LocationMap';
import { kmLabel } from '../services/location';
import { api } from '../services/api';
import { confirmAction } from '../services/confirm';
import { money, niceDate, STATUS_LABELS } from '../services/format';
import { colors } from '../theme';

const waNumber = (p) => (p || '').replace(/\D/g, '').replace(/^0/, '92');

export default function AdminOrderDetailScreen({ route }) {
  return <OrderDetail id={route.params.id} />;
}

/*
  One order, for staff. Its own page on phones; on wide screens the Orders page also shows it on the right
  (onClose: the panel's close button, onChanged: the list refreshes after a change, tick: refresh with the list).
*/
export function OrderDetail({ id, onClose, onChanged, tick = 0 }) {
  const navigation = useNavigation();
  const { isOwner, isCashier, branches } = useAuth();
  const { data: o, loading, error, reload, refresh, refreshing, setData, silentReload } = useLoad(
    () => api.adminOrder(id).then((r) => r.order), [id],
  );
  const firstTick = useRef(tick);
  useEffect(() => { if (tick !== firstTick.current) silentReload(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const panel = onClose ? { onBack: onClose, backIcon: 'close' } : {};
  const [busy, setBusy] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  const run = async (key, fn) => {
    setBusy(key);
    try {
      const r = await fn();
      setData({ ...r.order, customer_orders: o.customer_orders });
      onChanged?.();
      Toast.show({ type: 'success', text1: r.message });
      setCancelOpen(false);
      return true;
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not update the order', text2: e.message, visibilityTime: 7000 });
      return false;
    } finally {
      setBusy('');
    }
  };
  const setStatus = (status, why) => run(status, () => api.setOrderStatus(o.id, status, why));
  // Give to rider (shared with the kitchen panel); keeps the customer's order count shown here
  const team = useTeamActions((order) => {
    if (order) setData((prev) => ({ ...order, customer_orders: prev?.customer_orders })); else reload();
    onChanged?.();
  });

  if (loading) return <Screen title="Order" {...panel}><Loading /></Screen>;
  if (error) return <Screen title="Order" {...panel}><ErrorBox message={error} onRetry={reload} /></Screen>;

  const confirm = async () => {
    if (await confirmAction('Confirm this order?', `Stock will be taken from ${o.branch_name} and ${o.name} will be notified.`, 'Confirm')) setStatus('confirmed');
  };

  const actions = [];
  const btn = (key, title, onPress, variant = 'success', icon) => (
    <Button key={key} testID={`act-${key}`} title={title} variant={variant} icon={icon} loading={busy === key || (key === 'rider' && !!team.busy)} onPress={onPress} style={{ flex: 1 }} />
  );
  if (o.status === 'pending') actions.push(btn('confirmed', 'Confirm order', confirm, 'success', 'checkmark-circle-outline'));
  const delivery = o.fulfilment !== 'pickup';
  if (o.status === 'confirmed') {
    actions.push(delivery
      ? btn('ready_for_delivery', 'Ready for delivery', () => setStatus('ready_for_delivery'), 'primary', 'restaurant-outline')
      : btn('ready', 'Ready for pickup', () => setStatus('ready'), 'primary', 'bag-check-outline'));
  }
  if (delivery && ['ready_for_delivery', 'out_for_delivery'].includes(o.status)) {
    actions.push(btn('rider', o.rider_id ? 'Change rider' : 'Give to rider', () => team.openAssign(o), 'primary', 'bicycle-outline'));
  }
  if (['confirmed', 'ready_for_delivery', 'out_for_delivery', 'ready'].includes(o.status)) {
    actions.push(btn('delivered', o.fulfilment === 'pickup' ? 'Picked up' : 'Delivered', () => setStatus('delivered'), 'success', 'checkmark-done-outline'));
  }
  if (o.status === 'delivered') {
    actions.push(btn('completed', 'Mark completed', () => setStatus('completed'), 'success', 'checkmark-circle'));
  }
  // A completed order taken in the app is final
  const locked = o.status === 'completed' && !!o.created_by;
  if (!isCashier && !locked && (o.status === 'delivered' || o.status === 'completed')) {
    actions.push(btn('return', 'Record a return', () => navigation.navigate('ReturnForm', { order: o }), 'outline', 'return-down-back-outline'));
  }
  const canCancel = !['delivered', 'completed', 'cancelled'].includes(o.status);

  // Owner / branch admin can move an order to any status (stock follows on the server)
  const STATUS_ORDER = ['pending', 'confirmed', 'ready_for_delivery', 'out_for_delivery', 'ready', 'delivered', 'completed', 'cancelled'];
  const statusOptions = STATUS_ORDER
    .filter((st) => st !== o.status && (delivery ? st !== 'ready' : !['ready_for_delivery', 'out_for_delivery'].includes(st)))
    .map((st) => ({ value: st, label: st === 'delivered' && !delivery ? 'Picked up' : STATUS_LABELS[st] }));
  const changeStatus = async (st) => {
    if (st === 'cancelled') { setCancelOpen(true); return; }
    const stockNote = o.status === 'pending' || o.status === 'cancelled'
      ? (st === 'pending' ? '' : ` Stock will be taken from ${o.branch_name}.`)
      : (st === 'pending' ? ' The items go back into stock.' : '');
    if (await confirmAction(`Change to "${STATUS_LABELS[st]}"?`, `${o.name} will be notified.${stockNote}`, 'Change')) setStatus(st);
  };

  return (
    <Screen
      {...panel}
      title={o.order_no}
      subtitle={`${niceDate(o.created_at)} · ${o.branch_name}${o.created_by_name ? ` · by ${o.created_by_name}` : ''}`}
      right={<StatusBadge status={o.status} />}
      onRefresh={refresh}
      refreshing={refreshing}
      footer={actions.length || canCancel ? (
        <Footer>
          <View style={{ flexDirection: 'row', gap: 10 }}>{actions}</View>
          {canCancel && <Button title="Cancel order" variant="outline" small onPress={() => setCancelOpen(true)} style={{ marginTop: actions.length ? 8 : 0 }} />}
        </Footer>
      ) : null}
    >
      <Card>
        <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{o.name}</Text>
        <Text style={s.itemSub}>{o.phone} · {o.email}</Text>
        <Text style={[s.itemSub, { color: colors.text, marginTop: 6 }]}>
          {o.fulfilment === 'pickup' ? 'Pickup from shop' : `Deliver to: ${o.address}`}
        </Text>
        {!!o.note && <Text style={[s.itemSub, { color: colors.warning, marginTop: 4 }]}>Note: {o.note}</Text>}
        {!!o.rider_name && <Text style={[s.itemSub, { color: colors.text, marginTop: 4 }]}>Rider: {o.rider_name}{o.rider_phone ? ` · ${o.rider_phone}` : ''}</Text>}
        <Text style={[s.itemMeta, { marginTop: 4 }]}>{o.customer_orders} order{o.customer_orders === 1 ? '' : 's'} from this customer</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Button small variant="ghost" icon="call-outline" title="Call" onPress={() => Linking.openURL(`tel:${o.phone}`)} style={{ flex: 1 }} />
          <Button small variant="ghost" icon="logo-whatsapp" title="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${waNumber(o.phone)}`)} style={{ flex: 1 }} />
          <Button small variant="ghost" icon="share-social-outline" title="Bill" onPress={() => navigation.navigate('Bill', { id: o.id })} style={{ flex: 1 }} />
        </View>
        {/* Always here, whatever the order's status (Shop settings decide whether bills also print by themselves) */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <PrintBillButton order={o} style={{ flex: 1 }} />
          {/* Next customer: back to the shop to take a new order (same as "New order" on the Orders page) */}
          <Button testID="order-new" variant="outline" icon="add-circle-outline" title="New order" onPress={() => navigation.navigate('Home')} style={{ flex: 1 }} />
        </View>
      </Card>

      <CustomerLocation o={o} />

      {isOwner && o.status === 'pending' && branches.length > 1 && (
        <SelectField
          label="Branch handling this order"
          value={o.branch_id}
          options={branches.filter((b) => b.status === 'active').map((b) => ({ value: b.id, label: `${b.name}${b.is_main ? ' (main)' : ''}`, sub: b.address }))}
          onChange={(bid) => bid !== o.branch_id && run('assign', () => api.assignOrder(o.id, bid))}
        />
      )}

      {o.can_edit && (
        <Button testID="edit-order" title="Change items, discount or charges" icon="create-outline" variant="ghost"
          onPress={() => navigation.navigate('PosOrder', { order: o })} style={{ marginBottom: 14 }} />
      )}
      {locked ? (
        <Text style={[s.itemMeta, { marginBottom: 14 }]}>This order is completed and can no longer be changed.</Text>
      ) : (
      <SelectField
        label="Change status (any stage)"
        value=""
        placeholder={`Now: ${STATUS_LABELS[o.status] || o.status}`}
        options={statusOptions}
        searchable={false}
        onChange={changeStatus}
      />
      )}

      <SectionTitle>Payment</SectionTitle>
      <PaymentCard order={o} staff busy={busy}
        onVerify={() => run('verified', () => api.setPaymentStatus(o.id, 'verified'))}
        onReject={(why) => run('rejected', () => api.setPaymentStatus(o.id, 'rejected', why))} />

      {!!o.review && (
        <>
          <SectionTitle right={isCashier ? null : <Text style={s.itemMeta} onPress={() => navigation.navigate('Reviews')}>All reviews ›</Text>}>Customer review</SectionTitle>
          <ReviewView review={o.review} />
        </>
      )}

      <SectionTitle>Items</SectionTitle>
      <OrderItems order={o} showCost={o.status !== 'pending' && o.status !== 'cancelled'} />
      <OrderTotals order={o} showProfit />

      {o.returns?.length > 0 && (
        <>
          <SectionTitle>Returns</SectionTitle>
          <Card>
            {o.returns.map((r) => <KV key={r.id} label={`${niceDate(r.at)} · ${r.by}${r.note ? ` · ${r.note}` : ''}`} value={`-${money(r.refund)}`} tone="bad" />)}
          </Card>
        </>
      )}

      <SectionTitle>History</SectionTitle>
      <Card>
        {o.events.map((e, i) => (
          <View key={i} style={{ paddingVertical: 5 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>{e.label}{e.note && e.note !== 'Order placed' ? ` — ${e.note}` : ''}</Text>
            <Text style={s.itemMeta}>{niceDate(e.at)} · {e.by}</Text>
          </View>
        ))}
      </Card>

      {team.picker}
      <Modal visible={cancelOpen} transparent animationType="fade" onRequestClose={() => setCancelOpen(false)}>
        <KeyboardAvoidingView behavior="padding" style={[s.modalBack, { justifyContent: 'center', padding: 24 }]}>
          <View style={[s.card, { padding: 18 }]}>
            <Text style={[s.sheetTitle, { marginBottom: 8 }]}>Cancel order?</Text>
            {o.status !== 'pending' && <Text style={{ color: colors.muted, marginBottom: 10 }}>The items go back into stock.</Text>}
            <Field label="Reason (sent to the customer)" value={reason} onChangeText={setReason} placeholder="e.g. Item not available" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Keep" variant="outline" onPress={() => setCancelOpen(false)} style={{ flex: 1 }} />
              <Button title="Cancel order" variant="danger" loading={busy === 'cancelled'} onPress={() => setStatus('cancelled', reason)} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

// Where the customer was when they ordered (sent by their phone at checkout)
function CustomerLocation({ o }) {
  const l = o.location;
  if (!l) {
    // Staff orders never have one; say so only on customers' orders
    return o.created_by ? null : <Text style={[s.itemMeta, { marginBottom: 14 }]}>The customer did not share their location.</Text>;
  }
  const open = () => Linking.openURL(l.maps_url);
  return (
    <>
      <SectionTitle>Customer location</SectionTitle>
      <Card style={{ gap: 10 }}>
        <LocationMap lat={l.lat} lng={l.lng} image={l.map_image || undefined} onPress={open} />
        {l.out_of_range && (
          <Text style={{ color: colors.danger, fontWeight: '800' }} testID="order-far">
            Outside delivery range: {kmLabel(l.distance_km)} away (range {kmLabel(l.range_km)})
          </Text>
        )}
        <Text style={s.itemMeta}>
          {l.distance_km != null && !l.out_of_range ? `${kmLabel(l.distance_km)} from the shop${l.range_km ? ` · within ${kmLabel(l.range_km)} range` : ''} · ` : ''}
          {l.lat}, {l.lng}{l.accuracy ? ` · accurate to about ${l.accuracy} m` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small icon="map-outline" title="Open in Google Maps" onPress={open} style={{ flex: 1 }} testID="order-map" />
          <Button small variant="ghost" icon="navigate-outline" title="Directions" onPress={() => Linking.openURL(l.directions_url)} style={{ flex: 1 }} />
        </View>
      </Card>
    </>
  );
}
