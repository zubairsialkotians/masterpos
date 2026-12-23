import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { useAuth } from './AuthContext';
import { useCart, lineDiscount } from './CartContext';
import { money } from '../services/format';
import { deliveryFee, shopCharges, round2 } from '../services/qty';
import { colors } from '../theme';

/*
  The order's money before checkout, worked out like the checkout does by default: items, delivery (when
  delivery was chosen), the shop's default tax and service charge (Shop settings), and the grand total.
  A discount or other changes are made at checkout.
*/
export function cartCharges(shop, lines, draft) {
  const subtotal = round2(lines.reduce((a, l) => a + round2(l.qty * l.price), 0));
  const itemsDiscount = round2(lines.reduce((a, l) => a + (lineDiscount(l)?.off || 0), 0));
  const fee = deliveryFee(shop, subtotal, draft?.fulfilment === 'delivery' ? 'delivery' : 'pickup');
  const c = shopCharges(shop, subtotal, fee);
  return { subtotal, itemsDiscount, fee, tax: c.tax, service: c.service, total: c.total };
}

export function useCartCharges() {
  const { shop } = useAuth();
  const cart = useCart();
  return cartCharges(shop, cart.lines, cart.draft);
}

// compact: the slim order panel
export function CartTotals({ compact, style }) {
  const c = useCartCharges();
  const Row = ({ label, value, tone, bold }) => (
    <View style={st.row}>
      <Text style={[st.label, compact && st.small, bold && st.bold]}>{label}</Text>
      <Text style={[st.value, compact && st.small, bold && st.boldValue, bold && compact && { fontSize: 18 }, tone && { color: tone }]}>{value}</Text>
    </View>
  );
  const extra = c.fee > 0 || c.tax.amount > 0 || c.service.amount > 0;
  return (
    <View style={style} testID="cart-totals">
      <Row label="Items total" value={money(c.subtotal)} bold={!extra} />
      {c.itemsDiscount > 0 && <Row label="Item discounts (included)" value={`-${money(c.itemsDiscount)}`} tone={colors.success} />}
      {c.fee > 0 && <Row label="Delivery" value={`+${money(c.fee)}`} />}
      {c.tax.amount > 0 && <Row label={`Tax${c.tax.label}`} value={`+${money(c.tax.amount)}`} />}
      {c.service.amount > 0 && <Row label={`Service charge${c.service.label}`} value={`+${money(c.service.amount)}`} />}
      {extra && <Row label="Grand total" value={money(c.total)} bold />}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingVertical: 2 },
  label: { color: colors.muted, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  value: { color: colors.text, fontSize: 14, fontWeight: '700' },
  small: { fontSize: 12 },
  bold: { color: colors.text, fontSize: 15, fontWeight: '800' },
  boldValue: { color: colors.heading, fontSize: 22, fontWeight: '900' },
});
