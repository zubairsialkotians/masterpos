import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { round2, cleanQty } from '../services/qty';
import { money } from '../services/format';

const CartContext = createContext(null);

export function useCart() {
  const scoped = useContext(ScopeContext);
  const ctx = useContext(CartContext);
  if (scoped) return scoped;
  if (!ctx) throw new Error('useCart must be inside CartProvider');
  return ctx;
}

/*
  Cart lines: { item_id, size, name, unit, price, image, qty, min_qty, qty_step, max_qty, qty_options }
  size: '' for normal items; for fast food the size name (S, M, L…) — each size is its own line
  at that size's price. Kept on the phone (works for guests). Prices are refreshed from the
  server on the cart screen, and the server prices the order again when it's placed.
*/
export const lineKey = (itemId, size) => `${itemId}|${size || ''}`;
/*
  Custom item: typed at the counter (name + price), not in the catalogue, no stock (staff only).
  In the app its item_id is a made-up text id ("c…") so each one is its own line; the server gets custom: 1 + name + price.
*/
export const isCustomLine = (l) => !!l.custom;
export const newCustomId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const customLine = ({ id, name, price, qty = 1 }) => ({
  item_id: id || newCustomId(), custom: true, size: '', name: String(name).trim(), unit: 'pcs', price: Number(price) || 0, image: '',
  qty: Number(qty) || 1, min_qty: 1, qty_step: 1, max_qty: null, qty_options: [],
});
// What the server takes for a line (shared by orders, offline orders and order changes)
export const linePayload = (l) => (l.custom
  ? { custom: 1, name: l.name, qty: l.qty, price: l.price }
  : { item_id: l.item_id, size: l.size || '', qty: l.qty, price: l.price, list_price: Math.max(Number(l.was) || 0, Number(l.price) || 0), ...(l.price_set ? { price_set: 1 } : {}) });
// Staff changed this line's price in the cart (base: the menu price before the change)
export const isPriceChanged = (l) => !!l.price_set && Math.abs((Number(l.price) || 0) - (Number(l.base) || 0)) > 0.001;
// Catalogue item ids only (custom items aren't on the server's list)
export const catalogueIds = (lines) => [...new Set(lines.filter((l) => !l.custom).map((l) => l.item_id))].join(',');
export const lineName = (l) => (l.size ? `${l.name} (${l.size})` : l.name);
const EMPTY_DRAFT = { name: '', phone: '', address: '', note: '', fulfilment: '' };
const sizeOf = (p, size) => (p.sizes || []).find((z) => z.name === size);

// Inside <LinesScope value={store}> (changing a placed order's items), useCart() works on that store instead of the cart
const ScopeContext = createContext(null);
export function LinesScope({ value, children }) {
  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

// The item's own discount (Items → Discount): its normal price ("was") and how it is shown ("10% off")
const wasOf = (p, size) => Number(size ? sizeOf(p, size)?.was : (p.discount_type ? p.compare_price : 0)) || 0;
const discLabel = (p) => (p.discount_type === 'percent' ? `${Number(p.discount_value)}% off` : p.discount_type === 'fixed' ? `${money(p.discount_value)} off` : '');
// { was, off, label } of a cart / order line with an item discount, or null
export function lineDiscount(l) {
  const was = Number(l.was ?? l.list_price) || 0;
  const price = Number(l.price) || 0;
  if (!(was > price + 0.001)) return null;
  return { was, off: round2((was - price) * (Number(l.qty) || 0)), label: l.disc_label || '' };
}
const lineFrom = (p, qty, size = '') => ({
  item_id: p.id, size: size || '', name: p.name, unit: p.unit, price: size ? sizeOf(p, size)?.price ?? p.price : p.price, image: p.image,
  was: wasOf(p, size), disc_label: discLabel(p),
  min_qty: p.min_qty, qty_step: p.qty_step, max_qty: p.max_qty, qty_options: p.qty_options || [], qty: cleanQty(qty),
});
const same = (l, itemId, size) => l.item_id === itemId && (l.size || '') === (size || '');

/*
  Lines with the cart's rules (add, set, remove, sizes as their own lines). The cart uses it, and so does
  changing the items of an order already placed (PosOrderScreen), so the shop grid and order panel work for both.
*/
export function useLineStore(initial = []) {
  const [lines, setLines] = useState(initial);

  // Adds to what's already there
  const add = useCallback((p, qty, size = '') => {
    setLines((prev) => {
      const cur = prev.find((l) => same(l, p.id, size));
      if (!cur) return [...prev, lineFrom(p, qty, size)];
      return prev.map((l) => (same(l, p.id, size)
        ? { ...lineFrom(p, l.qty + qty, size), price: l.price, ...(l.price_set ? { price_set: true, base: l.base, disc_label: '' } : {}) }
        : l));
    });
  }, []);

  // Sets the exact quantity (0 removes)
  const setQty = useCallback((itemId, qty, product, size = '') => {
    setLines((prev) => {
      if (qty <= 0) return prev.filter((l) => !same(l, itemId, size));
      const cur = prev.find((l) => same(l, itemId, size));
      if (!cur) return product ? [...prev, lineFrom(product, qty, size)] : prev;
      return prev.map((l) => (same(l, itemId, size) ? { ...l, qty: cleanQty(qty) } : l));
    });
  }, []);

  const remove = useCallback((itemId, size = '') => setLines((prev) => prev.filter((l) => !same(l, itemId, size))), []);
  // Staff: a new price for one line (null = back to the menu price). The server keeps it (price_set).
  const setPrice = useCallback((itemId, size, price) => {
    setLines((prev) => prev.map((l) => {
      if (!same(l, itemId, size)) return l;
      if (l.custom) return price == null ? l : { ...l, price: round2(Number(price) || 0) };
      const base = l.price_set ? Number(l.base) || 0 : Number(l.price) || 0;
      if (price == null || Math.abs(Number(price) - base) < 0.001) {
        const { price_set, base: _b, ...rest } = l; // eslint-disable-line no-unused-vars
        return { ...rest, price: base };
      }
      return { ...l, price: round2(Number(price) || 0), price_set: true, base, disc_label: '' };
    }));
  }, []);

  // A custom item (name + price) as its own line
  const addCustom = useCallback((c) => setLines((prev) => [...prev, customLine(c)]), []);
  const clearLines = useCallback(() => setLines([]), []);

  // Fresh product data from the server: update prices/limits, drop what's gone (incl. removed sizes)
  const sync = useCallback((products) => {
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    setLines((prev) => prev
      .filter((l) => {
        if (l.custom) return true;
        const p = byId[l.item_id];
        if (!p) return false;
        const sized = (p.sizes || []).length > 0;
        return sized ? !!sizeOf(p, l.size) : !l.size;
      })
      .map((l) => {
        if (l.custom) return l;
        const fresh = { ...lineFrom(byId[l.item_id], l.qty, l.size), qty: l.qty };
        // A price staff changed stays; only the menu price under it is refreshed
        return l.price_set ? { ...fresh, price: l.price, price_set: true, base: fresh.price, disc_label: '' } : fresh;
      }));
  }, []);

  // Only the quantity rules and photo (keeps prices and lines no longer in the catalogue: placed orders)
  const applyRules = useCallback((products) => {
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    setLines((prev) => prev.map((l) => {
      const p = byId[l.item_id];
      return p ? { ...l, min_qty: p.min_qty, qty_step: p.qty_step, qty_options: p.qty_options || [], image: l.image || p.image } : l;
    }));
  }, []);

  return useMemo(() => ({
    lines, setLines, add, addCustom, setQty, setPrice, remove, clear: clearLines, sync, applyRules,
    count: lines.length,
    // qtyOf(id): all sizes together; qtyOf(id, size): that size only
    qtyOf: (id, size) => lines.filter((l) => l.item_id === id && (size === undefined || (l.size || '') === (size || '')))
      .reduce((a, l) => a + l.qty, 0),
    subtotal: round2(lines.reduce((a, l) => a + round2(l.qty * l.price), 0)),
  }), [lines, add, addCustom, setQty, setPrice, remove, clearLines, sync, applyRules]);
}

export function CartProvider({ children }) {
  // One order in progress per shop and login (MasterPOS switches shops when someone else logs in)
  const { shop, user } = useAuth();
  const cartKey = `cart_${shop?.id || 0}_${user?.id || 0}`;
  const store = useLineStore();
  const { lines, setLines } = store;
  // Customer details for the order being taken (voice ordering fills them; the staff checkout reads them)
  const [draft, setDraftState] = useState(EMPTY_DRAFT);
  const [loadedKey, setLoadedKey] = useState(null);
  const current = useRef(cartKey);

  useEffect(() => {
    current.current = cartKey;
    setLoadedKey(null);
    setLines([]);
    setDraftState(EMPTY_DRAFT);
    AsyncStorage.getItem(cartKey)
      .then((raw) => { if (current.current === cartKey && raw) setLines(JSON.parse(raw) || []); })
      .catch(() => {})
      .finally(() => { if (current.current === cartKey) setLoadedKey(cartKey); });
  }, [cartKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (loadedKey && loadedKey === cartKey) AsyncStorage.setItem(cartKey, JSON.stringify(lines)).catch(() => {});
  }, [lines, loadedKey, cartKey]);

  const clear = useCallback(() => { setLines([]); setDraftState(EMPTY_DRAFT); }, [setLines]);
  // Merges the given fields (empty values are ignored unless `replace`)
  const setDraft = useCallback((fields, replace = false) => setDraftState((prev) => ({
    ...prev, ...Object.fromEntries(Object.entries(fields || {}).filter(([k, v]) => k in EMPTY_DRAFT && (replace || (v !== '' && v != null)))),
  })), []);

  // Resume a held order: its items and customer details replace the current ones
  const restore = useCallback((held) => {
    setLines(Array.isArray(held?.lines) ? held.lines : []);
    setDraftState({ ...EMPTY_DRAFT, ...Object.fromEntries(Object.entries(held?.draft || {}).filter(([k]) => k in EMPTY_DRAFT)) });
  }, [setLines]);

  const value = useMemo(() => ({ ...store, loaded: loadedKey === cartKey, clear, draft, setDraft, restore }),
    [store, loadedKey, cartKey, clear, draft, setDraft, restore]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
