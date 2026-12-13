import AsyncStorage from '@react-native-async-storage/async-storage';
import { pkDateTime } from './format';
import { round2 } from './qty';

/*
  Held orders: an order being taken can be put aside ("Hold") to serve the next customer, and resumed later.
  Kept on this device only (AsyncStorage), per shop, so it works offline and survives closing the app.
  Each: { id, at ("Y-m-d H:i:s", Pakistan time), by, lines, draft, count, subtotal }
*/
const MAX = 50;
const keyOf = (shopId) => `held_orders_${shopId || 0}`;
const listeners = new Set();
const emit = (shopId) => listeners.forEach((fn) => { try { fn(shopId); } catch (_) { /* ignore */ } });
export function onHeldChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export async function listHeld(shopId) {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(keyOf(shopId))) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

async function save(shopId, list) {
  await AsyncStorage.setItem(keyOf(shopId), JSON.stringify(list.slice(0, MAX)));
  emit(shopId);
}

// Puts the order aside; newest first. Returns the held entry.
export async function holdOrder(shopId, { lines, draft, by }) {
  const entry = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: pkDateTime(),
    by: by || '',
    lines: lines || [],
    draft: draft || {},
    count: (lines || []).length,
    subtotal: round2((lines || []).reduce((a, l) => a + round2(l.qty * l.price), 0)),
  };
  const list = await listHeld(shopId);
  if (list.length >= MAX) throw new Error(`At most ${MAX} held orders. Resume or delete one first.`);
  await save(shopId, [entry, ...list]);
  return entry;
}

export async function removeHeld(shopId, id) {
  const list = await listHeld(shopId);
  await save(shopId, list.filter((h) => h.id !== id));
}
