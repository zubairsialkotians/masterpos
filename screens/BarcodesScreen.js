import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, FlatList, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '../components/i18nText';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { Screen, Footer, Button, SearchBar, Chip, ChipRow, Card, Field, LoadMore, s } from '../components/ui';
import { useAuth } from '../components/AuthContext';
import { api } from '../services/api';
import { bars, newStoreCode } from '../services/barcode';
import { LABEL_SIZES, getLabelSettings, saveLabelSettings, sizeOf, printLabels, labelCount } from '../services/labelPrint';
import { desktopBridge } from '../services/printer';
import { confirmAction } from '../services/confirm';
import { money } from '../services/format';
import { colors } from '../theme';

/*
  Barcode labels (owner / branch admin). Pick items (or custom labels), how many stickers of each, and print them
  on a label printer. Items with no barcode get one when you tap "Make barcode" (or when printing): it is saved as
  the item's SKU, so the same barcode prints every time and scanning it at the counter finds the item.
  Custom labels (things not in the menu, e.g. loose sugar packed in the shop) are kept on this device to reuse.
*/
const CUSTOM_KEY = 'custom_labels';
const readCustom = async () => {
  try {
    const raw = Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_KEY) : await AsyncStorage.getItem(CUSTOM_KEY);
    return JSON.parse(raw || '[]') || [];
  } catch (_) { return []; }
};
const writeCustom = async (list) => {
  const raw = JSON.stringify(list);
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_KEY, raw);
  else await AsyncStorage.setItem(CUSTOM_KEY, raw);
};
const priceOf = (it) => Number(it.sale_price ?? it.price) || 0;

export default function BarcodesScreen() {
  const { shop } = useAuth();
  const [cfg, setCfg] = useState(null);
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [custom, setCustom] = useState([]);
  const [qty, setQty] = useState({}); // key → number of stickers ("i12" item, "c<code>" custom)
  const [known, setKnown] = useState({}); // key → label { name, price, code } (kept when the search changes)
  const [editCustom, setEditCustom] = useState(null);
  const [printers, setPrinters] = useState(null);
  const [busy, setBusy] = useState(false);
  const desk = desktopBridge();

  useEffect(() => { getLabelSettings().then(setCfg); readCustom().then(setCustom); }, []);
  useEffect(() => { if (desk) desk.printers().then((l) => setPrinters(l || [])).catch(() => setPrinters([])); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setC = (patch) => setCfg((c) => { const n = { ...c, ...patch }; saveLabelSettings(n); return n; });

  // Items (active), searched by name or code
  const reqId = useRef(0);
  const load = (p = 1) => {
    const id = ++reqId.current;
    setLoading(true);
    api.adminItems({ search: q.trim(), status: 'active', page: p, per_page: 50 })
      .then((r) => { if (id !== reqId.current) return; setItems((cur) => (p === 1 ? r.items || [] : [...cur, ...(r.items || [])])); setPage(p); setHasMore(!!r.has_more); })
      .catch((e) => Toast.show({ type: 'error', text1: 'Could not load', text2: e.message }))
      .finally(() => { if (id === reqId.current) setLoading(false); });
  };
  useEffect(() => { const t = setTimeout(() => load(1), 300); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemLabel = (it) => ({ name: it.name, price: priceOf(it), code: it.sku || '' });
  const change = (key, label, n) => {
    setQty((x) => { const v = { ...x }; if (n > 0) v[key] = Math.min(500, n); else delete v[key]; return v; });
    setKnown((x) => ({ ...x, [key]: label }));
  };

  const makeBarcodes = async (ids) => {
    const r = await api.itemBarcodes(ids);
    const map = Object.fromEntries((r.items || []).map((x) => [x.id, x.sku]));
    setItems((cur) => cur.map((it) => (map[it.id] ? { ...it, sku: map[it.id] } : it)));
    setKnown((x) => {
      const v = { ...x };
      Object.entries(map).forEach(([id, sku]) => { if (v[`i${id}`]) v[`i${id}`] = { ...v[`i${id}`], code: sku }; });
      return v;
    });
    return { map, message: r.message };
  };
  const makeOne = async (it) => {
    try {
      const { message } = await makeBarcodes([it.id]);
      Toast.show({ type: 'success', text1: message });
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not save', text2: e.message });
    }
  };

  const chosen = Object.entries(qty).map(([key, n]) => ({ key, qty: n, ...(known[key] || {}) }));
  const total = chosen.reduce((a, l) => a + l.qty, 0);

  const print = async () => {
    if (!chosen.length) return;
    setBusy(true);
    try {
      // Items with no barcode yet get theirs first (saved, so the next print is the same)
      const missing = chosen.filter((l) => l.key[0] === 'i' && !l.code).map((l) => Number(l.key.slice(1)));
      let list = chosen;
      if (missing.length) {
        const { map } = await makeBarcodes(missing);
        list = chosen.map((l) => (l.key[0] === 'i' && !l.code ? { ...l, code: map[Number(l.key.slice(1))] || '' } : l));
      }
      await printLabels(list, cfg, shop?.name || '');
      Toast.show({ type: 'success', text1: `${labelCount(list)} labels`, text2: missing.length ? `${missing.length} new barcodes saved` : undefined });
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not print', text2: e.message });
    } finally {
      setBusy(false);
    }
  };

  const saveCustom = async (c, old) => {
    const next = [c, ...custom.filter((x) => x.code !== c.code && x.code !== old?.code)];
    setCustom(next);
    await writeCustom(next);
    if (old && old.code !== c.code && qty[`c${old.code}`]) { change(`c${old.code}`, null, 0); }
    if (qty[`c${c.code}`]) setKnown((x) => ({ ...x, [`c${c.code}`]: c }));
    setEditCustom(null);
  };
  const removeCustom = async (c) => {
    if (!(await confirmAction(`Remove ${c.name}?`, '', 'Remove', true))) return;
    const next = custom.filter((x) => x.code !== c.code);
    setCustom(next);
    await writeCustom(next);
    change(`c${c.code}`, null, 0);
  };

  const first = chosen.find((l) => l.code) || chosen[0];

  if (!cfg) return <Screen title="Barcode labels" />;

  const header = (
    <View>
      {/* Label size and what is printed on it */}
      <Card>
        <Text style={st.h}>Label size (mm)</Text>
        <ChipRow style={{ marginBottom: 6 }}>
          {LABEL_SIZES.map((z) => <Chip key={z.key} label={`${z.w} × ${z.h}`} active={cfg.size === z.key} onPress={() => setC({ size: z.key })} />)}
        </ChipRow>
        <ChipRow style={{ marginBottom: 0 }}>
          <Chip icon={cfg.name ? 'checkbox' : 'square-outline'} label="Item name" active={cfg.name} onPress={() => setC({ name: !cfg.name })} />
          <Chip icon={cfg.price ? 'checkbox' : 'square-outline'} label="Price" active={cfg.price} onPress={() => setC({ price: !cfg.price })} />
          <Chip icon={cfg.shop ? 'checkbox' : 'square-outline'} label="Shop name" active={cfg.shop} onPress={() => setC({ shop: !cfg.shop })} />
        </ChipRow>
        {desk && (
          <>
            <Text style={[st.h, { marginTop: 12 }]}>Label printer</Text>
            <ChipRow style={{ marginBottom: 0 }}>
              <Chip label="Ask every time" active={!cfg.device} onPress={() => setC({ device: '' })} />
              {(printers || []).map((p) => <Chip key={p.name} label={p.displayName} active={cfg.device === p.name} onPress={() => setC({ device: p.name })} />)}
            </ChipRow>
            <Text style={[s.itemMeta, { marginTop: 6 }]}>Set the label size in the printer's settings in Windows too (Printing preferences → paper size).</Text>
          </>
        )}
        {first && <LabelPreview label={first} cfg={cfg} shopName={shop?.name} />}
      </Card>

      {/* Custom labels: kept on this device */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 8 }}>
        <Text style={[st.h, { flex: 1, marginBottom: 0 }]}>Custom labels</Text>
        <Button small variant="outline" icon="add" title="Custom label" onPress={() => setEditCustom({})} testID="custom-label" />
      </View>
      {!custom.length && <Text style={[s.itemMeta, { marginTop: 0, marginBottom: 10 }]}>For things not in the menu, e.g. sugar or rice packed in the shop. Saved on this device to print again.</Text>}
      {custom.map((c) => (
        <Row key={`c${c.code}`} title={c.name} code={c.code} price={c.price} n={qty[`c${c.code}`] || 0}
          onN={(n) => change(`c${c.code}`, c, n)} onEdit={() => setEditCustom(c)} onRemove={() => removeCustom(c)} />
      ))}

      <Text style={[st.h, { marginTop: 10 }]}>Items</Text>
      <SearchBar value={q} onChangeText={setQ} placeholder="Search by name or item code (SKU)" />
    </View>
  );

  return (
    <Screen title="Barcode labels" subtitle={total ? `${total} labels` : 'Print barcode stickers'} scroll={false}
      footer={(
        <Footer>
          {!!chosen.length && (
            <TouchableOpacity onPress={() => { setQty({}); }} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
              <Text style={{ color: colors.danger, fontWeight: '700' }}>Clear</Text>
            </TouchableOpacity>
          )}
          <Button title={total ? `Print ${total} labels` : 'Choose labels to print'} icon="print-outline" onPress={print} loading={busy} disabled={!total} testID="labels-print" />
        </Footer>
      )}>
      <FlatList
        data={items}
        keyExtractor={(it) => String(it.id)}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={!loading ? <Text style={[s.itemMeta, { textAlign: 'center', paddingVertical: 20 }]}>No items found</Text> : null}
        ListFooterComponent={<LoadMore hasMore={hasMore} loading={loading} onPress={() => load(page + 1)} />}
        renderItem={({ item: it }) => (
          <Row title={it.name} code={it.sku} price={priceOf(it)} n={qty[`i${it.id}`] || 0}
            onN={(n) => change(`i${it.id}`, itemLabel(it), n)} onMake={!it.sku ? () => makeOne(it) : null} />
        )}
      />
      {editCustom && <CustomLabelForm value={editCustom} onSave={saveCustom} onClose={() => setEditCustom(null)} />}
    </Screen>
  );
}

// One item / custom label: name, code, price and how many stickers
function Row({ title, code, price, n, onN, onMake, onEdit, onRemove }) {
  const [text, setText] = useState(String(n || ''));
  useEffect(() => { setText(n ? String(n) : ''); }, [n]);
  return (
    <View style={[st.row, n > 0 && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
      <TouchableOpacity style={{ flex: 1 }} onPress={() => onN(n ? n : 1)} activeOpacity={0.7} onLongPress={onEdit}>
        <Text style={st.name} numberOfLines={1}>{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
          {code ? <Text style={st.code}>{code}</Text> : <Text style={[st.code, { color: colors.warning }]}>No barcode</Text>}
          {price > 0 && <Text style={s.itemMeta}>{money(price)}</Text>}
          {onMake && <TouchableOpacity onPress={onMake} hitSlop={6}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>Make barcode</Text></TouchableOpacity>}
          {onEdit && <TouchableOpacity onPress={onEdit} hitSlop={6}><Ionicons name="create-outline" size={16} color={colors.primary} /></TouchableOpacity>}
          {onRemove && <TouchableOpacity onPress={onRemove} hitSlop={6}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>}
        </View>
      </TouchableOpacity>
      <View style={st.stepper}>
        <TouchableOpacity onPress={() => onN(Math.max(0, n - 1))} hitSlop={6} disabled={!n}><Ionicons name="remove-circle-outline" size={26} color={n ? colors.primary : colors.faint} /></TouchableOpacity>
        <TextInput value={text} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 3); setText(d); onN(Number(d) || 0); }}
          keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.faint} style={st.qty} selectTextOnFocus />
        <TouchableOpacity onPress={() => onN(n + 1)} hitSlop={6}><Ionicons name="add-circle" size={26} color={colors.primary} /></TouchableOpacity>
      </View>
    </View>
  );
}

// What one sticker looks like (bars drawn with views)
function LabelPreview({ label, cfg, shopName }) {
  const z = sizeOf(cfg.size);
  const b = label.code ? bars(label.code) : null;
  const W = 220;
  const H = Math.round((W * z.h) / z.w);
  const runs = useMemo(() => {
    if (!b) return [];
    const out = [];
    let i = 0;
    while (i < b.modules.length) { let j = i; while (j < b.modules.length && b.modules[j] === b.modules[i]) j += 1; out.push([b.modules[i] === '1', j - i]); i = j; }
    return out;
  }, [b?.modules]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ marginTop: 12, alignItems: 'center' }}>
      <View style={[st.label, { width: W, height: H }]}>
        {cfg.shop && !!shopName && <Text style={st.lShop} numberOfLines={1}>{shopName}</Text>}
        {cfg.name && <Text style={st.lName} numberOfLines={2}>{label.name}</Text>}
        <View style={{ flex: 1, flexDirection: 'row', marginVertical: 3, paddingHorizontal: 6 }}>
          {b ? runs.map(([black, w], k) => <View key={k} style={{ flex: w, backgroundColor: black ? '#000' : '#fff' }} />)
            : <Text style={[s.itemMeta, { alignSelf: 'center', flex: 1, textAlign: 'center' }]}>Barcode is made when you print</Text>}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', direction: 'ltr' }}>
          <Text style={st.lCode}>{b ? b.text : ''}</Text>
          {cfg.price && label.price > 0 && <Text style={st.lPrice}>{money(label.price)}</Text>}
        </View>
      </View>
      <Text style={[s.itemMeta, { marginTop: 4 }]}>{z.w} × {z.h} mm</Text>
    </View>
  );
}

function CustomLabelForm({ value, onSave, onClose }) {
  const [name, setName] = useState(value.name || '');
  const [price, setPrice] = useState(value.price ? String(value.price) : '');
  const [code, setCode] = useState(value.code || newStoreCode());
  const [err, setErr] = useState('');
  const save = () => {
    if (!name.trim()) { setErr('Enter the item name'); return; }
    if (!bars(code.trim())) { setErr('Enter the barcode'); return; }
    onSave({ name: name.trim(), price: Number(String(price).replace(/,/g, '')) || 0, code: code.trim() }, value.code ? value : null);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={[s.modalBack, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <View style={st.card}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>{value.code ? 'Change details' : 'Custom label'}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}><Ionicons name="close" size={24} color={colors.muted} /></TouchableOpacity>
          </View>
          <Field label="Item name" value={name} onChangeText={(v) => { setName(v); setErr(''); }} placeholder="e.g. Sugar 1 kg" autoFocus />
          <Field label="Price (optional)" value={price} onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="0" />
          <Field label="Barcode" value={code} onChangeText={(v) => { setCode(v.trim()); setErr(''); }} autoCapitalize="none"
            hint="Made for you (starts with 2, only for your shop). Or type / scan the packet's own barcode." />
          <TouchableOpacity onPress={() => setCode(newStoreCode())} style={{ alignSelf: 'flex-start', marginTop: -6, marginBottom: 12 }}>
            <Text style={{ color: colors.primary, fontWeight: '800' }}>New barcode</Text>
          </TouchableOpacity>
          {!!err && <Text style={{ color: colors.danger, fontWeight: '700', marginBottom: 8 }}>{err}</Text>}
          <Button title="Save" icon="checkmark" onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  h: { fontWeight: '800', color: colors.text, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 10, marginBottom: 8 },
  name: { fontWeight: '800', color: colors.text, fontSize: 15 },
  code: { fontSize: 12, color: colors.muted, fontWeight: '700', letterSpacing: 0.5 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qty: { width: 46, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontWeight: '800', color: colors.text, backgroundColor: colors.surface, paddingHorizontal: 2 },
  label: { backgroundColor: '#fff', borderRadius: 6, borderWidth: 1, borderColor: '#cfd6d2', padding: 6 },
  lShop: { fontSize: 9, fontWeight: '700', color: '#000', textAlign: 'center' },
  lName: { fontSize: 11, fontWeight: '800', color: '#000', textAlign: 'center' },
  lCode: { fontSize: 10, fontWeight: '700', color: '#000' },
  lPrice: { fontSize: 11, fontWeight: '800', color: '#000' },
  card: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderRadius: 22, padding: 18 },
});
