import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { barcodeSvg, bars } from './barcode';
import { desktopBridge } from './printer';
import { money } from './format';

/*
  Barcode labels for label printers (Xprinter, TSC, Zebra, Godex… set up in Windows / macOS) or any printer.
  Each label is one page of the label's size, so a label printer feeds one sticker per label.
  Desktop app: straight to the chosen label printer (or the print window). Browser: the print window.
  Phone: the phone's print screen.
*/
export const LABEL_SIZES = [
  { key: '38x25', w: 38, h: 25 },
  { key: '40x30', w: 40, h: 30 },
  { key: '50x25', w: 50, h: 25 },
  { key: '50x30', w: 50, h: 30 },
  { key: '58x40', w: 58, h: 40 },
  { key: '100x50', w: 100, h: 50 },
];
export const DEFAULT_LABEL = { size: '38x25', name: true, price: true, shop: false, device: '' };
const KEY = 'label_printer';

export async function getLabelSettings() {
  try {
    const raw = Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : await AsyncStorage.getItem(KEY);
    return { ...DEFAULT_LABEL, ...(raw ? JSON.parse(raw) : {}) };
  } catch (_) {
    return { ...DEFAULT_LABEL };
  }
}
export async function saveLabelSettings(cfg) {
  const raw = JSON.stringify(cfg);
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(KEY, raw);
  else await AsyncStorage.setItem(KEY, raw);
}
export const sizeOf = (key) => LABEL_SIZES.find((z) => z.key === key) || LABEL_SIZES[0];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/*
  labels: [{ name, price, code, qty }] → one page per sticker (qty of each).
  The barcode takes the room left after the name / price lines; text is black and bold for thermal printers.
*/
export function labelsHtml(labels, cfg, shopName = '') {
  const z = sizeOf(cfg.size);
  const small = z.h <= 25;
  const fs = Math.max(6.5, Math.min(11, z.h / 3.6)); // pt
  const pages = [];
  labels.forEach((l) => {
    if (!bars(l.code)) return;
    const n = Math.max(0, Math.min(500, Math.round(Number(l.qty) || 0)));
    const one = `<div class="lb">
      <div class="shop">${cfg.shop && shopName ? esc(shopName) : ''}</div>
      <div class="name">${cfg.name && l.name ? esc(l.name) : ''}</div>
      <div class="bc">${barcodeSvg(l.code, { height: 40 })}</div>
      <div class="foot"><span class="code">${esc(bars(l.code).text)}</span>${cfg.price && Number(l.price) > 0 ? `<span class="price">${esc(money(l.price))}</span>` : ''}</div>
    </div>`;
    for (let i = 0; i < n; i += 1) pages.push(one);
  });
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: ${z.w}mm ${z.h}mm; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    * { box-sizing: border-box; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Tahoma, "Segoe UI", sans-serif; }
    .lb { width: ${z.w}mm; height: ${z.h - 0.4}mm; padding: ${small ? 1 : 1.5}mm ${small ? 1.5 : 2.5}mm; display: grid;
      grid-template-rows: auto auto minmax(0, 1fr) auto; overflow: hidden; page-break-after: always; break-after: page; page-break-inside: avoid; }
    .lb:last-child { page-break-after: auto; break-after: auto; }
    .shop { font-size: ${fs * 0.8}pt; font-weight: 700; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .name { font-size: ${fs}pt; font-weight: 800; line-height: 1.1; text-align: center; max-height: 2.25em; overflow: hidden; }
    .bc { position: relative; min-height: 0; margin: 0.6mm 0; }
    .bc svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
    .foot { grid-row: 4; display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; font-size: ${fs * 0.85}pt; font-weight: 700; }
    .foot .code { letter-spacing: 0.5px; }
    .foot .price { font-size: ${fs * 1.05}pt; font-weight: 800; }
  </style></head><body>${pages.join('')}</body></html>`;
}

export const labelCount = (labels) => labels.reduce((a, l) => a + (bars(l.code) ? Math.max(0, Math.round(Number(l.qty) || 0)) : 0), 0);

export async function printLabels(labels, cfg, shopName) {
  const html = labelsHtml(labels, cfg, shopName);
  const z = sizeOf(cfg.size);
  const desk = desktopBridge();
  if (desk) {
    const r = await desk.printHtml({ html, device: cfg.device || '', silent: !!cfg.device, copies: 1, pageMm: { w: z.w, h: z.h } });
    if (r && r.ok === false) throw new Error(r.error || 'The printer did not print');
    return;
  }
  if (Platform.OS === 'web') {
    const doc = globalThis.document;
    const frame = doc.createElement('iframe');
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', visibility: 'hidden' });
    doc.body.appendChild(frame);
    const w = frame.contentWindow;
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } finally { setTimeout(() => frame.remove(), 60000); } }, 200);
    return;
  }
  const pt = (mm) => Math.round((mm * 72) / 25.4);
  await Print.printAsync({ html, width: pt(z.w), height: pt(z.h) });
}
