import { qrSvg } from './qr';
import { DEVELOPER_PHONE } from '../config';

// Last line of every bill and document
export const DEVELOPER_LINE = `Software development: ${DEVELOPER_PHONE.replace(/^(\d{4})(\d+)$/, '$1 $2')}`;
import { money, niceDate, currencySymbol, qtyLabel, STATUS_LABELS, paymentLabel } from './format';
import { round2 } from './qty';

/*
  Printable documents (bill, order sheet) as one plain "model".
  The same model is drawn twice:
    components/DocView.js  → on screen, and captured as the shared image
    docHtml() below        → the shared PDF (expo-print)
  so the image and the PDF always show the same thing.

  model = {
    title, stamp?,                       // stamp: big red word, e.g. CANCELLED
    company: { name, logo_url, support_phone, bill_caption },
    qr?: { url, label },                 // QR code at the bottom (Shop settings → QR code link)
    from: [lines],                       // branch name / address / phone
    meta: [[label, value]],              // bill no, date …
    party?: { heading, lines: [first line is bold] },
    summary?: [[label, value]],          // boxes under the header (order sheet)
    blocks: [{ heading?, sub?, columns: [{ label, w, align }], rows: [{ cells, bold? }], foot?: [label, value] }],
    totals?: [{ label, value, bold?, big?, tone? }],
    notes?: [text],
  }
  A cell is a string or { text, sub }.
*/

// Plain number for table cells (the currency is in the column header)
export const num = (v) => (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
/*
  Bill header (Shop settings → Bill header). By default: the shop's name and logo, then the branch's name,
  address and phone. Each shop can set its own name for the bill, its own lines (with {branch} {address} {phone}
  filled in for the branch that made the order) and hide the logo.
*/
const companyOf = (shop = {}) => ({
  name: String(shop.bill_name || '').trim() || shop.name || '',
  logo_url: shop.bill_logo === false ? '' : shop.logo_url || '',
  support_phone: shop.phone || '', bill_caption: shop.bill_caption || '',
});
export const DEFAULT_BILL_HEADER = '{branch}\n{address}\nPh: {phone}';
// b: { branch_name, branch_address, branch_phone } (an order, a return, or a branch for the preview)
export function billHeaderLines(shop = {}, b = {}) {
  const custom = String(shop.bill_header || '').trim();
  if (!custom) return [b.branch_name, b.branch_address, b.branch_phone ? `Ph: ${b.branch_phone}` : ''].filter(Boolean);
  const fill = { branch: b.branch_name, address: b.branch_address, phone: b.branch_phone };
  return custom.split('\n')
    .map((line) => {
      const tokens = line.match(/\{(branch|address|phone)\}/gi) || [];
      // A line made only for a value that's missing (e.g. "Ph: {phone}" with no phone) is left out
      if (tokens.length && tokens.every((t) => !fill[t.slice(1, -1).toLowerCase()])) return '';
      return line.replace(/\{(branch|address|phone)\}/gi, (_, k) => fill[k.toLowerCase()] || '').replace(/\s{2,}/g, ' ').trim();
    })
    .filter(Boolean);
}

/*
  Return slip for a walk-in return (Return mode). Printed like a bill: shaped like an order with is_return,
  { is_return, return_no, created_at, by, note, branch_*, refund, items: [{ name, unit, qty, price, line_total, restock }] }
*/
export function buildReturnSlip(r, shop) {
  const cur = currencySymbol();
  const damaged = r.items.filter((it) => !it.restock).length;
  return {
    title: 'RETURN',
    stamp: '',
    company: companyOf(shop),
    from: billHeaderLines(shop, r),
    meta: [['Return', r.return_no], ['Date', niceDate(r.created_at)], ...(r.by ? [['By', r.by]] : [])],
    blocks: [{
      columns: [
        { label: '#', w: 0.5 }, { label: 'Item', w: 3.2 }, { label: 'Qty', w: 1.4, align: 'right' },
        { label: 'Rate', w: 1.3, align: 'right' }, { label: `Refund (${cur})`, w: 1.7, align: 'right' },
      ],
      rows: r.items.map((it, i) => ({
        cells: [String(i + 1), { text: it.name, sub: it.restock ? '' : 'damaged' }, qtyLabel(it.qty, it.unit), num(it.price), num(it.line_total)],
      })),
    }],
    totals: [{ label: 'Refund to customer', value: money(r.refund), bold: true, big: true, tone: 'bad' }],
    notes: [r.note ? `Reason: ${r.note}` : '', damaged ? `${damaged} damaged item${damaged === 1 ? '' : 's'} not put back in stock` : ''].filter(Boolean),
    qr: null,
  };
}

// Customer bill / receipt for one order (no costs). A walk-in return (is_return) prints as a return slip.
export function buildBill(o, shop) {
  if (o.is_return) return buildReturnSlip(o, shop);
  const cur = currencySymbol();
  const cancelled = o.status === 'cancelled';
  // An item with its own discount: the rate is its normal price, and the discount shows under the name
  const offOf = (it) => {
    const list = Number(it.list_price) || 0;
    return list > Number(it.price) + 0.001 ? { list, off: round2((list - it.price) * it.qty) } : null;
  };
  const rows = o.items.map((it, i) => {
    const d = offOf(it);
    const sub = [d ? `discount −${num(d.off)} (${num(it.price)} each)` : '', it.returned_qty > 0 ? `returned ${qtyLabel(it.returned_qty, it.unit)}` : ''].filter(Boolean).join(' · ');
    return { cells: [String(i + 1), { text: it.name, sub }, qtyLabel(it.qty, it.unit), num(d ? d.list : it.price), num(it.line_total)] };
  });
  const itemsOff = round2(o.items.reduce((a, it) => a + (offOf(it)?.off || 0), 0));
  const totals = [
    ...(itemsOff > 0 ? [{ label: 'Items at normal price', value: money(round2(o.subtotal + itemsOff)) }, { label: 'Item discounts', value: `-${money(itemsOff)}`, tone: 'good' }] : []),
    { label: 'Items', value: money(o.subtotal) },
    { label: o.fulfilment === 'pickup' ? 'Pickup' : 'Delivery', value: o.delivery_fee ? money(o.delivery_fee) : 'Free' },
    ...(o.discount > 0 ? [{ label: `Discount${o.discount_type === 'percent' ? ` (${Number(o.discount_value)}%)` : ''}`, value: `-${money(o.discount)}` }] : []),
    ...(o.tax > 0 ? [{ label: `Tax${o.tax_type === 'percent' ? ` (${Number(o.tax_value)}%)` : ''}`, value: `+${money(o.tax)}` }] : []),
    ...(o.service > 0 ? [{ label: `Service charge${o.service_type === 'percent' ? ` (${Number(o.service_value)}%)` : ''}`, value: `+${money(o.service)}` }] : []),
    { label: 'Total', value: money(o.total), bold: true, big: true },
  ];
  // Counter orders: the cash given and the change given back
  if (o.on_credit) {
    // Delivery on credit: what was received and what the customer still owes (kept in the shop's ledger)
    totals.push({ label: 'Cash received', value: money(o.cash_received || 0), divider: true });
    totals.push({ label: 'Balance due (credit)', value: money(o.credit_due != null ? o.credit_due : round2(Math.max(0, o.total - (o.cash_received || 0)))), bold: true });
  } else if (o.cash_received > 0) {
    totals.push({ label: 'Cash received', value: money(o.cash_received), divider: true });
    totals.push({ label: 'Change', value: money(round2(Math.max(0, o.cash_received - o.total))), bold: true });
  }
  if (o.refunded > 0) {
    totals.push({ label: 'Refunded (returns)', value: `-${money(o.refunded)}`, tone: 'bad', divider: true });
    totals.push({ label: 'Net paid', value: money(o.total - o.refunded), bold: true });
  }
  // Delivery: the customer's account with the shop (ledger), last on the bill — who has to pay whom, and how much
  const L = o.fulfilment === 'delivery' && !cancelled ? o.ledger : null;
  if (L) {
    const prev = round2(Number(L.previous) || 0);
    const now = round2(Number(L.balance) || 0);
    if (Math.abs(prev) > 0.004) totals.push({ label: prev > 0 ? 'Previous balance (you owe)' : 'Previous balance (we owe you)', value: money(Math.abs(prev)), divider: true });
    if (L.this_order > 0.004) totals.push({ label: 'This order on credit', value: `+${money(L.this_order)}`, divider: Math.abs(prev) <= 0.004 });
    totals.push(now > 0.004 ? { label: 'You have to pay', value: money(now), bold: true, big: true, divider: !(Math.abs(prev) > 0.004 || L.this_order > 0.004) }
      : now < -0.004 ? { label: 'We have to pay you', value: money(-now), bold: true, big: true, divider: !(Math.abs(prev) > 0.004 || L.this_order > 0.004) }
        : { label: 'Your balance', value: 'Settled', bold: true, divider: !(Math.abs(prev) > 0.004 || L.this_order > 0.004) });
  }
  return {
    title: o.invoice ? 'INVOICE' : 'BILL',
    stamp: cancelled ? 'CANCELLED' : '',
    company: companyOf(shop),
    from: billHeaderLines(shop, o),
    // o.invoice: a bill for an order not placed yet (kept in Held orders): no status / payment
    meta: o.invoice ? [['Invoice', o.order_no], ['Date', niceDate(o.created_at)]] : [
      ['Order', o.order_no],
      ['Date', niceDate(o.created_at)],
      ['Status', STATUS_LABELS[o.status] || o.status],
      ['Payment', paymentLabel(o) + (o.payment_status === 'verified' ? ' (paid)' : '')],
    ],
    party: {
      heading: o.fulfilment === 'pickup' ? 'Customer (pickup)' : 'Deliver to',
      lines: [o.name, o.fulfilment === 'pickup' ? '' : o.address, `Ph: ${o.phone}`].filter(Boolean),
    },
    blocks: [{
      columns: [
        { label: '#', w: 0.5 }, { label: 'Item', w: 3.2 }, { label: 'Qty', w: 1.4, align: 'right' },
        { label: 'Rate', w: 1.3, align: 'right' }, { label: `Amount (${cur})`, w: 1.7, align: 'right' },
      ],
      rows,
    }],
    totals,
    notes: [o.note ? `Note: ${o.note}` : '', cancelled && o.cancel_reason ? `Cancelled: ${o.cancel_reason}` : ''].filter(Boolean),
    qr: shop?.qr_url ? { url: shop.qr_url, label: shop.qr_label || 'Scan me' } : null,
  };
}

/* ---------------- HTML (PDF) ---------------- */

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cellHtml = (c) => (typeof c === 'object' && c
  ? `${esc(c.text)}${c.sub ? `<div class="sub">${esc(c.sub)}</div>` : ''}`
  : esc(c));

// logoSrc: a data: URI (so the PDF never waits on the network) or the URL
export function docHtml(m, logoSrc) {
  const c = m.company;
  const toneCls = (t) => (t === 'good' ? 'good' : t === 'bad' ? 'bad' : '');
  const blocks = m.blocks.map((b) => {
    const total = b.columns.reduce((a, col) => a + col.w, 0);
    const cols = b.columns.map((col) => `<col style="width:${((col.w / total) * 100).toFixed(2)}%">`).join('');
    const head = b.columns.map((col) => `<th class="${col.align === 'right' ? 'r' : ''}">${esc(col.label)}</th>`).join('');
    const rows = b.rows.map((r) => `<tr class="${r.bold ? 'b' : ''}">${r.cells.map((cell, i) =>
      `<td class="${b.columns[i]?.align === 'right' ? 'r' : ''}">${cellHtml(cell)}</td>`).join('')}</tr>`).join('');
    const foot = b.foot ? `<tr class="foot"><td colspan="${b.columns.length - 1}">${esc(b.foot[0])}</td><td class="r">${esc(b.foot[1])}</td></tr>` : '';
    return `<div class="block">${b.heading ? `<div class="bh">${esc(b.heading)}</div>` : ''}${b.sub ? `<div class="bs">${esc(b.sub)}</div>` : ''}
      <table class="grid"><colgroup>${cols}</colgroup><thead><tr>${head}</tr></thead><tbody>${rows}${foot}</tbody></table></div>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title)}</title>
<style>
  @page { margin: 28px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, "Segoe UI", Arial, sans-serif; color: #111827; font-size: 12px; margin: 0; }
  .top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #1d4ed8; padding-bottom: 12px; }
  .co { display: flex; gap: 12px; align-items: center; min-width: 0; flex: 1; }
  .right { flex-shrink: 0; }
  .co img { width: 64px; height: 64px; object-fit: contain; }
  .name { font-size: 20px; font-weight: 600; color: #0b1020; }
  .muted { color: #64748b; }
  .title { font-size: 22px; font-weight: 600; color: #1d4ed8; text-align: right; letter-spacing: 1px; }
  .meta { margin-top: 4px; border-collapse: collapse; margin-left: auto; }
  .meta td { padding: 1px 0 1px 10px; text-align: right; white-space: nowrap; border: none; }
  .meta td:first-child { color: #64748b; }
  .stamp { color: #c0392b; border: 2px solid #c0392b; display: inline-block; padding: 2px 10px; font-weight: 600; margin-top: 6px; letter-spacing: 2px; }
  .party { margin: 12px 0; }
  .party .h { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 500; letter-spacing: .5px; }
  .party .l1 { font-size: 15px; font-weight: 600; }
  .summary { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  .summary div { border: 1px solid #e2e7f0; border-radius: 6px; padding: 6px 10px; }
  .summary b { display: block; font-size: 14px; }
  .summary span { font-size: 10px; color: #64748b; }
  .block { margin-top: 12px; page-break-inside: avoid; }
  .bh { font-weight: 600; font-size: 13px; }
  .bs { color: #64748b; font-size: 11px; margin-bottom: 4px; }
  table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .grid th { background: #e8eefc; color: #1e3a8a; font-size: 11px; text-align: left; padding: 6px; }
  .grid td { padding: 6px; border-bottom: 1px solid #e2e7f0; vertical-align: top; word-wrap: break-word; }
  .grid .r { text-align: right; }
  .sub { color: #64748b; font-size: 10px; }
  .grid tr.foot td { font-weight: 600; border-bottom: none; background: #f3f5f9; }
  .totals { margin: 12px 0 0 auto; width: 60%; border-collapse: collapse; }
  .totals td { border: none; padding: 3px 6px; }
  .totals td:last-child { text-align: right; white-space: nowrap; }
  .totals tr.b td { font-weight: 600; }
  .totals tr.big td { font-size: 15px; border-top: 1px solid #111827; padding-top: 6px; }
  .totals tr.div td { border-top: 1px dashed #94a3b8; padding-top: 6px; }
  .good { color: #15803d; } .bad { color: #c0392b; }
  .notes { margin-top: 12px; color: #64748b; font-size: 11px; }
  .dev { margin-top: 10px; text-align: center; color: #94a3b8; font-size: 10px; }
  .pfoot { margin-top: 18px; text-align: center; border-top: 1px solid #e2e7f0; padding-top: 10px; }
  .caption { font-style: italic; white-space: pre-line; }
  .qr { text-align: center; margin-top: 14px; page-break-inside: avoid; }
  .qr svg { display: block; margin: 0 auto; }
  .qr .ql { font-weight: 600; font-size: 13px; margin-top: 4px; }
</style></head><body>
<div class="top">
  <div class="co">${logoSrc ? `<img src="${esc(logoSrc)}">` : ''}<div>
    <div class="name">${esc(c.name)}</div>
    ${m.from.map((l) => `<div class="muted">${esc(l)}</div>`).join('')}
  </div></div>
  <div class="right">
    <div class="title">${esc(m.title)}</div>
    <table class="meta">${m.meta.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
    ${m.stamp ? `<div style="text-align:right"><span class="stamp">${esc(m.stamp)}</span></div>` : ''}
  </div>
</div>
${m.party ? `<div class="party"><div class="h">${esc(m.party.heading)}</div>${m.party.lines.map((l, i) =>
    `<div class="${i ? 'muted' : 'l1'}">${esc(l)}</div>`).join('')}</div>` : ''}
${m.summary ? `<div class="summary">${m.summary.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
${blocks}
${m.totals ? `<table class="totals">${m.totals.map((t) =>
    `<tr class="${[t.bold && 'b', t.big && 'big', t.divider && 'div'].filter(Boolean).join(' ')}"><td>${esc(t.label)}</td><td class="${toneCls(t.tone)}">${esc(t.value)}</td></tr>`).join('')}</table>` : ''}
${m.notes?.length ? `<div class="notes">${m.notes.map((n) => `<div>${esc(n)}</div>`).join('')}</div>` : ''}
${m.qr ? `<div class="qr">${qrSvg(m.qr.url, 120)}<div class="ql">${esc(m.qr.label)}</div></div>` : ''}
${c.bill_caption || c.support_phone ? `<div class="pfoot">
  ${c.bill_caption ? `<div class="caption">${esc(c.bill_caption)}</div>` : ''}
  ${c.support_phone ? `<div class="muted">For support call: <b>${esc(c.support_phone)}</b></div>` : ''}
</div>` : ''}
<div class="dev">${esc(DEVELOPER_LINE)}</div>
</body></html>`;
}
