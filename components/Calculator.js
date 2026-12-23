import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, TouchableOpacity, ScrollView, Platform, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { s } from './ui';
import { colors } from '../theme';

/*
  A plain calculator for staff (order page header, next to "Held orders"). It changes nothing in the order:
  it is only for working out sums. It keeps the last answer and a few past sums while the app is open.
  Desktop: type with the keyboard too (0-9 . + - * / % · Enter = · Backspace · Esc / Delete clear).
*/
const OPS = ['+', '−', '×', '÷'];
const opOf = { '+': '+', '-': '−', '*': '×', x: '×', X: '×', '/': '÷' };

// "12+3×4" → 24 (× ÷ before + −). Returns null when it can't be worked out (e.g. ÷ 0).
function evaluate(expr) {
  const tokens = [];
  let num = '';
  for (const ch of expr) {
    if (OPS.includes(ch) && num !== '' && num !== '-') { tokens.push(Number(num), ch); num = ''; }
    else if (ch === '−' && num === '') num = '-'; // a minus sign at the start of a number
    else num += ch;
  }
  if (num === '' || num === '-') tokens.pop(); else tokens.push(Number(num));
  if (!tokens.length || tokens.some((t) => typeof t === 'number' && !Number.isFinite(t))) return null;
  const sum = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const n = tokens[i + 1];
    if (op === '×') sum[sum.length - 1] *= n;
    else if (op === '÷') { if (n === 0) return null; sum[sum.length - 1] /= n; } else sum.push(op === '−' ? -n : n);
  }
  const r = sum.reduce((a, b) => a + b, 0);
  return Number.isFinite(r) ? Math.round(r * 1e8) / 1e8 : null;
}

const show = (n) => (n == null ? 'Error' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 }));
const pretty = (expr) => expr.replace(/\d+(\.\d*)?/g, (m) => {
  const [a, b] = m.split('.');
  return Number(a).toLocaleString('en-US') + (b !== undefined ? `.${b}` : '');
});

// Kept between openings (the calculator is separate from the order)
const memory = { expr: '', history: [] };

export function CalculatorButton({ style }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={[st.btn, style]} testID="open-calculator">
        <Ionicons name="calculator-outline" size={16} color={colors.muted} />
        <Text style={st.btnText}>Calculator</Text>
      </TouchableOpacity>
      {open && <CalculatorSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function CalculatorSheet({ onClose }) {
  const [expr, setExprState] = useState(memory.expr);
  const [history, setHistory] = useState(memory.history);
  const [done, setDone] = useState(false); // just pressed =: a digit starts a new sum
  const setExpr = (v) => { memory.expr = v; setExprState(v); };
  const live = expr && !OPS.includes(expr.slice(-1)) && OPS.some((o) => expr.slice(1).includes(o)) ? evaluate(expr) : null;

  const lastNumber = (e) => e.split(/[+−×÷]/).pop();
  const press = (k) => {
    if (k === 'C') { setExpr(''); setDone(false); return; }
    if (k === '⌫') { setExpr(done ? '' : expr.slice(0, -1)); setDone(false); return; }
    if (k === '=') {
      const r = evaluate(expr);
      if (r == null || !OPS.some((o) => expr.slice(1).includes(o))) return;
      const h = [{ expr, result: r }, ...history].slice(0, 8);
      memory.history = h;
      setHistory(h);
      setExpr(String(r));
      setDone(true);
      return;
    }
    if (k === '%') {
      // 200+10% → 200+20 · 50% → 0.5
      const n = lastNumber(expr);
      if (!n || n === '-') return;
      const head = expr.slice(0, expr.length - n.length);
      const base = head ? evaluate(head.slice(0, -1)) : null;
      const op = head.slice(-1);
      const v = (op === '+' || op === '−') && base != null ? (base * Number(n)) / 100 : Number(n) / 100;
      setExpr(head + String(Math.round(v * 1e8) / 1e8));
      setDone(false);
      return;
    }
    if (OPS.includes(k)) {
      if (!expr) { if (k === '−') setExpr('−'); return; }
      if (expr === '−') return;
      // Change the last operator instead of adding a second one
      setExpr(OPS.includes(expr.slice(-1)) ? expr.slice(0, -1) + k : expr + k);
      setDone(false);
      return;
    }
    // Digit or point
    const base = done ? '' : expr;
    const n = lastNumber(base);
    if (k === '.' && n.includes('.')) return;
    if (base.length > 60) return;
    const add = k === '.' && (n === '' || n === '-') ? '0.' : k === '00' && (n === '' || n === '-' || n === '0') ? '0' : k;
    if (n === '0' && /^\d/.test(add)) { setExpr(base.slice(0, -1) + (add === '00' ? '0' : add)); setDone(false); return; } // no leading zeros
    setExpr(base + add);
    setDone(false);
  };

  // Desktop keyboard
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      let k = null;
      if (/^[0-9.]$/.test(e.key)) k = e.key;
      else if (opOf[e.key]) k = opOf[e.key];
      else if (e.key === '%') k = '%';
      else if (e.key === 'Enter' || e.key === '=') k = '=';
      else if (e.key === 'Backspace') k = '⌫';
      else if (e.key === 'Delete') k = 'C';
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (!k) return;
      e.preventDefault();
      e.stopPropagation();
      pressRef.current(k);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const keys = [
    ['C', '⌫', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['00', '0', '.', '='],
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[s.modalBack, { justifyContent: 'center', alignItems: 'center', padding: 16 }]}>
        <View style={st.card} testID="calculator">
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Calculator</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10} testID="calculator-close"><Ionicons name="close" size={24} color={colors.muted} /></TouchableOpacity>
          </View>
          <Text style={st.note}>Only for working out sums. It doesn't change the order.</Text>

          <View style={st.display}>
            <Text style={st.expr} numberOfLines={2} adjustsFontSizeToFit testID="calc-expr">{expr ? pretty(expr) : '0'}</Text>
            <Text style={st.live} numberOfLines={1}>{live != null && !done ? `= ${show(live)}` : ' '}</Text>
          </View>

          {keys.map((row) => (
            <View key={row.join('')} style={st.row}>
              {row.map((k) => {
                const op = OPS.includes(k) || k === '%';
                const eq = k === '=';
                const fn = k === 'C' || k === '⌫';
                return (
                  <TouchableOpacity key={k} onPress={() => press(k)} activeOpacity={0.7} testID={`calc-${k}`}
                    style={[st.key, op && st.keyOp, eq && st.keyEq, fn && st.keyFn]}>
                    {k === '⌫'
                      ? <Ionicons name="backspace-outline" size={22} color={colors.danger} />
                      : <Text style={[st.keyText, op && { color: colors.primary }, eq && { color: colors.onBrand }, k === 'C' && { color: colors.danger }]}>{k}</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}

          {history.length > 0 && (
            <View style={st.history}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                <Text style={[s.itemMeta, { flex: 1, fontWeight: '800', marginTop: 0 }]}>Recent</Text>
                <TouchableOpacity onPress={() => { memory.history = []; setHistory([]); }} hitSlop={8}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Clear</Text></TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 110 }}>
                {history.map((h, i) => (
                  // Tap a past answer to carry on from it
                  <TouchableOpacity key={i} onPress={() => { setExpr(String(h.result)); setDone(true); }} style={st.histRow}>
                    <Text style={st.histExpr} numberOfLines={1}>{pretty(h.expr)} =</Text>
                    <Text style={st.histResult}>{show(h.result)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
          {Platform.OS === 'web' && <Text style={[st.note, { marginTop: 8, marginBottom: 0, textAlign: 'center' }]}>Keyboard: numbers, + − * / %, Enter =, Backspace, Esc closes</Text>}
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  btnText: { color: colors.muted, fontWeight: '800', fontSize: 13 },
  card: { width: '100%', maxWidth: 360, backgroundColor: colors.surface, borderRadius: 22, padding: 16 },
  note: { fontSize: 12, color: colors.faint, marginBottom: 10 },
  display: { backgroundColor: colors.surface2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, minHeight: 84, justifyContent: 'flex-end' },
  expr: { fontSize: 30, fontWeight: '800', color: colors.text, textAlign: 'right' },
  live: { fontSize: 15, fontWeight: '700', color: colors.muted, textAlign: 'right', marginTop: 2 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  key: { flex: 1, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  keyOp: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  keyFn: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
  keyEq: { backgroundColor: colors.primary, borderColor: colors.primary },
  keyText: { fontSize: 22, fontWeight: '800', color: colors.text },
  history: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, marginTop: 2 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  histExpr: { flex: 1, color: colors.muted, fontSize: 13 },
  histResult: { color: colors.text, fontWeight: '800', fontSize: 14 },
});
