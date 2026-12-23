import React, { useRef } from 'react';
import { View, ScrollView, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, s } from './ui';
import { CustomItemButton } from './CustomItem';
import { CartTotals } from './CartTotals';
import { HoldButton } from './HeldOrders';
import { ProductImage, QtyStepper, DiscountNote } from './shop';
import { useCart, lineKey, lineName, lineDiscount, isPriceChanged } from './CartContext';
import { PriceTag } from './PriceEdit';
import { QuickPlaceButton, InvoiceLink } from './PosCheckout';
import { confirmAction } from '../services/confirm';
import { money } from '../services/format';
import { round2 } from '../services/qty';
import { colors } from '../theme';

/*
  Tablets: owner / branch admin / cashier see the order being taken on the right of the shop,
  so every item they tap shows up there at once. Phones keep the cart bar and cart screen.
*/
export const SPLIT_MIN_WIDTH = 700;

/*
  Items are added at the bottom of the list: when one is added, scroll down so it can be seen.
  Changing a quantity or removing a line leaves the scroll where it is.
  Spread the result on the ScrollView: <ScrollView {...useScrollToNewLine(count)}>
*/
export function useScrollToNewLine(count) {
  const ref = useRef(null);
  const last = useRef(count);
  const pending = useRef(false);
  if (count > last.current) pending.current = true;
  last.current = count;
  return {
    ref,
    onContentSizeChange: () => {
      if (!pending.current) return;
      pending.current = false;
      ref.current?.scrollToEnd?.({ animated: true });
    },
  };
}
// Kept slim so more of the items fit on the left
export const panelWidth = (width) => (width >= 1100 ? 340 : width >= 900 ? 310 : 280);
export const isSplit = (width, isSeller) => !!isSeller && width >= SPLIT_MIN_WIDTH;

// title / checkoutTitle / note: changing a placed order uses its own words; clearable: show "Clear"
// onCheckoutHere: also offer "Checkout here", which finishes the order in this panel (the shop screen)
export function CartPanel({ width, onCheckout, onCheckoutHere, title = 'Current order', checkoutTitle = 'Customer & charges', checkoutIcon = 'arrow-forward',
  note = 'Discount and other changes on the next step.', clearable = true, bottomInset = true, charges = true }) {
  const cart = useCart();
  const insets = useSafeAreaInsets();
  const scroll = useScrollToNewLine(cart.count);
  const d = cart.draft || {};
  const customer = [d.name, d.phone, d.fulfilment === 'delivery' ? 'Delivery' : d.fulfilment === 'pickup' ? 'Takeaway' : ''].filter(Boolean).join(' · ');

  const clear = async () => {
    if (await confirmAction('Clear this order?', 'All items and customer details are removed.', 'Clear', true)) cart.clear();
  };

  return (
    <View style={[st.panel, { width, paddingBottom: 12 + (bottomInset ? insets.bottom : 0) }]} testID="cart-panel">
      <View style={st.head}>
        <View style={{ flex: 1 }}>
          <Text style={st.title}>{title}</Text>
          <Text style={st.sub}>{cart.count ? `${cart.count} item${cart.count === 1 ? '' : 's'}` : 'Tap items to add them'}</Text>
        </View>
        {/* New orders: put this one aside for the next customer (resume from "Held orders") */}
        {clearable && <HoldButton style={{ marginRight: 6 }} />}
        {clearable && cart.count > 0 && (
          <TouchableOpacity onPress={clear} hitSlop={8} style={st.clear} testID="panel-clear">
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 13 }}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      {!!customer && (
        <View style={st.customer}>
          <Ionicons name="person-outline" size={15} color={colors.primaryDark} />
          <Text style={st.customerText} numberOfLines={1}>{customer}</Text>
        </View>
      )}

      {!cart.count ? (
        <View style={st.empty}>
          <Ionicons name="receipt-outline" size={44} color={colors.primary} />
          <Text style={st.emptyText}>No items yet</Text>
          <Text style={[s.itemMeta, { textAlign: 'center' }]}>Items you add from the left appear here.</Text>
        </View>
      ) : (
        <ScrollView {...scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 4 }}>
          {cart.lines.map((l, i) => (
            <View key={lineKey(l.item_id, l.size)} style={[st.line, i > 0 && st.lineBorder]} testID={`panel-line-${l.item_id}${l.size ? `-${l.size}` : ''}`}>
              <ProductImage uri={l.image} style={st.img} iconSize={16} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <Text style={st.name} numberOfLines={2}>{lineName(l)}</Text>
                  <TouchableOpacity onPress={() => cart.remove(l.item_id, l.size)} hitSlop={8}>
                    <Ionicons name="close" size={16} color={colors.faint} />
                  </TouchableOpacity>
                </View>
                {!isPriceChanged(l) && <DiscountNote d={lineDiscount(l)} unit={l.size ? '' : l.unit} />}
                <PriceTag line={l} compact style={{ marginVertical: 3 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 108 }}>
                    <QtyStepper small compact editable product={l} qty={l.qty} onChange={(q) => cart.setQty(l.item_id, q, undefined, l.size)} />
                  </View>
                  <Text style={st.amount}>{money(round2(l.qty * l.price))}</Text>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <View style={st.foot}>
        <CustomItemButton style={{ alignSelf: 'flex-start', marginBottom: 8 }} />
        {/* Default charges (shop's tax / service charge, delivery) and the grand total, as checkout starts with */}
        {charges ? <CartTotals compact style={{ marginBottom: 6 }} /> : (
          <View style={st.totalRow}>
            <Text style={st.totalLabel}>Items total</Text>
            <Text style={st.total}>{money(cart.subtotal)}</Text>
          </View>
        )}
        {!!note && <Text style={[s.itemMeta, { marginBottom: 8, fontSize: 11 }]}>{note}</Text>}
        {onCheckoutHere && (
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
            <Button testID="panel-checkout-here" title="Checkout here" icon="card-outline" onPress={onCheckoutHere} disabled={!cart.count} variant="outline" small style={{ flex: 1, height: 46, paddingHorizontal: 6 }} />
            {/* Fast order: no checkout screen (takeaway, shop's default charges) */}
            <QuickPlaceButton small style={{ flex: 1, height: 46, paddingHorizontal: 6 }} />
          </View>
        )}
        <Button testID="panel-checkout" title={checkoutTitle} icon={checkoutIcon} onPress={onCheckout} disabled={!cart.count}
          variant={onCheckoutHere ? 'outline' : 'primary'} small={!!onCheckoutHere} />
        {clearable && <InvoiceLink style={{ marginTop: 2 }} />}
      </View>
    </View>
  );
}

// Tablet: pick sizes right on the shop screen. Tap a size to add it; − / + change it, − at 1 takes it out again.
export function SizePicker({ product, onClose }) {
  const cart = useCart();
  const insets = useSafeAreaInsets();
  if (!product) return null;
  // Return mode: no stock limit
  const p = cart.returning ? { ...product, max_qty: null } : product;
  const setN = (z, n) => cart.setQty(p.id, n, p, z.name);
  const total = p.sizes.reduce((a, z) => a + cart.qtyOf(p.id, z.name), 0);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity activeOpacity={1} style={st.sizeBack} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={[st.sizeCard, { marginBottom: insets.bottom }]}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle} numberOfLines={1}>{p.name}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 16 }}>Done</Text></TouchableOpacity>
          </View>
          <Text style={[s.itemMeta, { marginBottom: 12 }]}>Tap a size to add it. Use − to take one off.</Text>
          {p.sizes.map((z) => {
            const n = cart.qtyOf(p.id, z.name);
            const max = p.max_qty != null && total + 1 > p.max_qty + 1e-9;
            return (
              <TouchableOpacity key={z.name} activeOpacity={n ? 1 : 0.7} onPress={n ? undefined : () => setN(z, 1)} disabled={!n && max}
                style={[st.sizeRow, n > 0 && st.sizeOn, !n && max && { opacity: 0.4 }]} testID={`quick-size-${z.name}`}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.sizeName, n > 0 && { color: colors.primary }]}>{z.name}</Text>
                  <Text style={st.sizePrice}>{money(z.price)}{n > 1 ? `  ·  ${money(round2(n * z.price))}` : ''}</Text>
                </View>
                {n > 0 ? (
                  <View style={st.step}>
                    <TouchableOpacity style={st.stepBtn} onPress={() => setN(z, n - 1)} hitSlop={6} testID={`quick-size-${z.name}-dec`}>
                      <Ionicons name={n === 1 ? 'trash-outline' : 'remove'} size={20} color={colors.onBlack} />
                    </TouchableOpacity>
                    <Text style={st.stepText}>{n}</Text>
                    <TouchableOpacity style={[st.stepBtn, max && { opacity: 0.4 }]} disabled={max} onPress={() => setN(z, n + 1)} hitSlop={6} testID={`quick-size-${z.name}-inc`}>
                      <Ionicons name="add" size={20} color={colors.onBlack} />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={st.addPill}><Ionicons name="add" size={18} color={colors.onBrand} /><Text style={st.addPillText}>Add</Text></View>
                )}
              </TouchableOpacity>
            );
          })}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const st = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface, borderLeftWidth: 1, borderLeftColor: colors.border, paddingHorizontal: 10, paddingTop: 10,
    shadowColor: colors.shadow, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: -3, height: 0 }, elevation: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  title: { fontSize: 16, fontWeight: '900', color: colors.heading },
  sub: { color: colors.muted, fontSize: 12, marginTop: 1 },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 28, borderRadius: 14, backgroundColor: colors.dangerSoft },
  customer: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 4 },
  customerText: { flex: 1, color: colors.primaryDark, fontWeight: '700', fontSize: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  emptyText: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 8, marginBottom: 2 },
  line: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  lineBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  img: { width: 34, height: 34, borderRadius: 8 },
  name: { flex: 1, fontWeight: '700', color: colors.text, fontSize: 13 },
  amount: { flex: 1, textAlign: 'right', fontWeight: '800', color: colors.text, fontSize: 13, marginTop: 6 },
  foot: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 },
  totalLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  total: { fontSize: 18, fontWeight: '900', color: colors.heading },
  sizeBack: { flex: 1, backgroundColor: 'rgba(12,35,22,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sizeCard: { width: '100%', maxWidth: 460, backgroundColor: colors.surface, borderRadius: 22, padding: 18 },
  sizeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10,
    borderRadius: 14, borderWidth: 1.5, borderColor: colors.border,
  },
  sizeOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  sizeName: { fontSize: 17, fontWeight: '800', color: colors.text },
  sizePrice: { fontSize: 13, fontWeight: '700', color: colors.muted, marginTop: 2 },
  step: { flexDirection: 'row', alignItems: 'center', height: 42, borderRadius: 21, backgroundColor: colors.black, paddingHorizontal: 4 },
  stepBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#fff', fontWeight: '800', fontSize: 16, minWidth: 28, textAlign: 'center' },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.brand },
  addPillText: { color: colors.onBrand, fontWeight: '800' },
});
