import React, { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, KeyboardAvoidingView, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { Button, Field, s } from './ui';
import { useCart, lineName, isPriceChanged } from './CartContext';
import { money } from '../services/format';
import { round2 } from '../services/qty';
import { colors } from '../theme';

/*
  Staff (owner, branch admin, cashier): change one cart line's price while taking an order.
  The tag shows the price each; tapping it opens a small form. "Menu price" puts the normal price back.
  The server keeps the typed price (price_set) instead of the menu price.
*/
export function PriceTag({ line, compact, style }) {
  const [open, setOpen] = useState(false);
  const changed = isPriceChanged(line);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} hitSlop={6} style={[st.tag, changed && st.tagOn, style]}
        testID={`price-${line.item_id}${line.size ? `-${line.size}` : ''}`}>
        <Text style={[st.tagText, changed && { color: colors.primary }]} numberOfLines={1}>
          {compact ? money(line.price) : `${money(line.price)} each`}
        </Text>
        <Ionicons name="pencil" size={compact ? 11 : 12} color={changed ? colors.primary : colors.muted} />
      </TouchableOpacity>
      {changed && !compact && <Text style={st.was}>Menu price {money(line.base)}</Text>}
      <PriceForm line={line} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function PriceForm({ line, visible, onClose }) {
  const cart = useCart();
  const [price, setPrice] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (visible) { setPrice(String(Number(line.price) || 0)); setErr(''); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = line.price_set ? Number(line.base) || 0 : Number(line.price) || 0;
  const p = Number(String(price).replace(/,/g, ''));
  const save = () => {
    if (String(price).trim() === '' || !(p >= 0)) { setErr('Enter the price'); return; }
    if (p > 10000000) { setErr('The price is too large'); return; }
    cart.setPrice(line.item_id, line.size || '', p);
    onClose();
  };
  const reset = () => { cart.setPrice(line.item_id, line.size || '', null); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={[s.modalBack, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <View style={st.card}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Change price</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}><Ionicons name="close" size={24} color={colors.muted} /></TouchableOpacity>
          </View>
          <Text style={{ fontWeight: '800', color: colors.text }} numberOfLines={2}>{lineName(line)}</Text>
          <Text style={[s.itemMeta, { marginBottom: 12 }]}>
            {line.custom ? 'Custom item' : `Menu price ${money(base)}`} · this order only
          </Text>
          <Field label={line.size || !line.unit || line.unit === 'pcs' ? 'Price each' : `Price per ${line.unit}`} value={price}
            onChangeText={(v) => { setPrice(v.replace(/[^0-9.]/g, '')); setErr(''); }} placeholder="0" keyboardType="decimal-pad"
            autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={save} error={err || undefined} testID="price-input" />
          {String(price).trim() !== '' && p >= 0 && (
            <Text style={[s.itemMeta, { marginTop: -4, marginBottom: 12 }]}>
              {line.qty} × {money(p)} = <Text style={{ fontWeight: '800', color: colors.text }}>{money(round2(p * (Number(line.qty) || 0)))}</Text>
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!line.custom && line.price_set && (
              <Button variant="outline" title="Menu price" icon="refresh" onPress={reset} style={{ flex: 1 }} testID="price-reset" />
            )}
            <Button title="Save price" icon="checkmark" onPress={save} style={{ flex: 1 }} testID="price-save" />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2 },
  tagOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tagText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  was: { fontSize: 11, color: colors.faint, marginTop: 2 },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: 22, padding: 18 },
});
