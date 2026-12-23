import React, { useEffect, useState } from 'react';
import { View, Modal, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { s } from './ui';
import { useAuth } from './AuthContext';
import { useCart, lineName } from './CartContext';
import { cartCharges } from './CartTotals';
import { holdOrder, listHeld, removeHeld, onHeldChange } from '../services/heldOrders';
import { confirmAction } from '../services/confirm';
import { money, niceDate, qtyLabel } from '../services/format';
import { colors } from '../theme';

/*
  Hold an order and take the next one; resume it any time from "Held orders" on the order page.
  Kept on this device (works offline). Resuming while another order is open holds that one first, so nothing is lost.
*/
export function useHeldOrders() {
  const { shop } = useAuth();
  const shopId = shop?.id || 0;
  const [list, setList] = useState([]);
  useEffect(() => {
    let live = true;
    const load = () => listHeld(shopId).then((l) => { if (live) setList(l); });
    load();
    const off = onHeldChange((id) => { if (id === shopId) load(); });
    return () => { live = false; off(); };
  }, [shopId]);
  return list;
}

// Puts the current order aside and empties the cart for the next customer
export function useHoldCurrent() {
  const { shop, user } = useAuth();
  const cart = useCart();
  // draft: the customer's details typed at checkout, kept with the held order
  return async (quiet = false, draft = null) => {
    if (!cart.lines.length) return false;
    try {
      await holdOrder(shop?.id || 0, { lines: cart.lines, draft: { ...cart.draft, ...(draft || {}) }, by: user?.name || '' });
      cart.clear();
      if (!quiet) Toast.show({ type: 'success', text1: 'Order held', text2: 'Resume it from "Held orders" on the order page.', visibilityTime: 3000 });
      return true;
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not hold the order', text2: e.message });
      return false;
    }
  };
}

// "Hold" (cart panel / cart page)
export function HoldButton({ style, onHeld, label = 'Hold' }) {
  const cart = useCart();
  const hold = useHoldCurrent();
  if (!cart.lines.length || cart.returning) return null;
  return (
    <TouchableOpacity onPress={async () => { if (await hold()) onHeld?.(); }} hitSlop={8} style={[st.holdBtn, style]} testID="hold-order">
      <Ionicons name="pause-circle-outline" size={16} color={colors.warning} />
      <Text style={st.holdText}>{label}</Text>
    </TouchableOpacity>
  );
}

// "Held orders (n)" on the order page: opens the list to resume or delete
export function HeldOrdersButton({ style }) {
  const list = useHeldOrders();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={[st.listBtn, list.length > 0 && st.listBtnOn, style]} testID="held-orders">
        <Ionicons name="pause-circle" size={16} color={list.length ? colors.onBrand : colors.muted} />
        <Text style={[st.listText, list.length > 0 && { color: colors.onBrand }]}>Held orders{list.length ? ` (${list.length})` : ''}</Text>
      </TouchableOpacity>
      {open && <HeldOrdersSheet list={list} onClose={() => setOpen(false)} />}
    </>
  );
}

function HeldOrdersSheet({ list, onClose }) {
  const { shop } = useAuth();
  const cart = useCart();
  const hold = useHoldCurrent();
  const insets = useSafeAreaInsets();

  const resume = async (h) => {
    // Another order is open: hold it first so it isn't lost
    if (cart.lines.length && !(await hold(true))) return;
    const had = cart.lines.length > 0;
    cart.restore(h);
    await removeHeld(shop?.id || 0, h.id);
    onClose();
    Toast.show({ type: 'success', text1: 'Order resumed', text2: had ? 'The order you had open is now held.' : undefined, visibilityTime: 3000 });
  };
  const remove = async (h) => {
    if (await confirmAction('Delete this held order?', `${h.count} item${h.count === 1 ? '' : 's'} · ${money(h.subtotal)}. It can't be brought back.`, 'Delete', true)) {
      await removeHeld(shop?.id || 0, h.id);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.modalBack}>
        <View style={[s.sheet, { paddingBottom: 12 + insets.bottom, maxWidth: 640, width: '100%', alignSelf: 'center' }]} testID="held-sheet">
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Held orders</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 16 }}>Close</Text></TouchableOpacity>
          </View>
          {!list.length ? (
            <View style={{ alignItems: 'center', paddingVertical: 30, gap: 8 }}>
              <Ionicons name="pause-circle-outline" size={44} color={colors.faint} />
              <Text style={{ color: colors.muted, fontWeight: '700', textAlign: 'center' }}>No held orders. Tap "Hold" on an order to put it aside and take the next one.</Text>
            </View>
          ) : (
            <ScrollView>
              {list.map((h) => {
                const c = cartCharges(shop, h.lines, h.draft);
                const who = [h.draft?.name, h.draft?.phone, h.draft?.fulfilment === 'delivery' ? 'Delivery' : ''].filter(Boolean).join(' · ');
                const items = h.lines.slice(0, 3).map((l) => `${qtyLabel(l.qty, l.unit)} ${lineName(l)}`).join(', ') + (h.lines.length > 3 ? ` +${h.lines.length - 3} more` : '');
                return (
                  <View key={h.id} style={st.row} testID={`held-${h.id}`}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.title} numberOfLines={1}>{who || `${h.count} item${h.count === 1 ? '' : 's'}`} · {money(c.total)}</Text>
                      <Text style={st.items} numberOfLines={2}>{items}</Text>
                      <Text style={st.meta}>Held {niceDate(h.at)}{h.by ? ` · by ${h.by}` : ''}</Text>
                    </View>
                    <View style={{ gap: 6 }}>
                      <TouchableOpacity onPress={() => resume(h)} style={st.resume} testID={`held-resume-${h.id}`}>
                        <Ionicons name="play" size={14} color={colors.onBrand} />
                        <Text style={st.resumeText}>Resume</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => remove(h)} style={st.del} testID={`held-delete-${h.id}`}>
                        <Ionicons name="trash-outline" size={14} color={colors.danger} />
                        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  holdBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 28, borderRadius: 14, backgroundColor: colors.warningSoft || '#fff4e0' },
  holdText: { color: colors.warning, fontWeight: '800', fontSize: 12 },
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  listBtnOn: { backgroundColor: colors.warning, borderColor: colors.warning },
  listText: { color: colors.muted, fontWeight: '800', fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  title: { fontWeight: '800', color: colors.text, fontSize: 15 },
  items: { color: colors.text, fontSize: 13, marginTop: 2 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.brand, justifyContent: 'center' },
  resumeText: { color: colors.onBrand, fontWeight: '800', fontSize: 13 },
  del: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, justifyContent: 'center' },
});
