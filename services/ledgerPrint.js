import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { money, niceDate, pkDateTime } from './format';
import { desktopBridge } from './printer';

/*
  Printing the ledger: the list of accounts (with balances) or one account's statement, on A4.
  Desktop app: its print window; browser: the browser's print window; phone: the print dialog (also "Save as PDF").
*/
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const balanceWords = (b) => (b > 0.004 ? `${money(b)} to receive` : b < -0.004 ? `${money(-b)} to pay` : 'Settled');
const periodText = (from, to) => (from || to ? `${from ? niceDate(from, false) : 'Start'} – ${to ? niceDate(to, false) : 'today'}` : 'All dates');

function page(shop, title, sub, body) {
  const name = esc(shop?.bill_name || shop?.name || '');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: A4; margin: 12mm; }
    body { font-family: Arial, Tahoma, "Segoe UI", sans-serif; color: #000; font-size: 12px; margin: 0; }
    h1 { font-size: 18px; margin: 0; } h2 { font-size: 15px; margin: 10px 0 2px; }
    .sub { color: #333; margin: 2px 0; }
    .top { border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px; display: flex; justify-content: space-between; gap: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border-bottom: 1px solid #999; padding: 5px 4px; text-align: left; vertical-align: top; }
    th { border-top: 2px solid #000; border-bottom: 2px solid #000; font-size: 11px; text-transform: uppercase; }
    td.n, th.n { text-align: right; white-space: nowrap; }
    tr.b td { font-weight: 800; border-top: 2px solid #000; }
    .sum { display: flex; gap: 8px; margin: 8px 0; flex-wrap: wrap; }
    .sum div { border: 1px solid #000; border-radius: 6px; padding: 5px 8px; min-width: 110px; }
    .sum b { display: block; font-size: 14px; }
    .foot { margin-top: 14px; color: #333; font-size: 10px; text-align: center; }
  </style></head><body>
    <div class="top"><div><h1>${name}</h1><div class="sub">${esc(title)}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    <div class="sub" style="text-align:right">Printed ${esc(niceDate(pkDateTime()))}</div></div>
    ${body}
    <div class="foot">Balance: to receive = the shop gets this money · to pay = the shop owes this money</div>
  </body></html>`;
}

// The list of accounts (filtered as on screen)
export function ledgerListHtml(shop, { accounts, totals, from, to, filterText }) {
  const dated = !!(from || to);
  const rows = accounts.map((a) => `<tr>
      <td>${esc(a.name)}${a.kind !== 'customer' ? ` <span class="sub">(${esc(a.kind)})</span>` : ''}</td><td>${esc(a.phone)}</td>
      ${dated ? `<td class="n">${money(a.opening)}</td><td class="n">${money(a.debits)}</td><td class="n">${money(a.credits)}</td>` : ''}
      <td class="n">${esc(balanceWords(a.balance))}</td></tr>`).join('');
  const body = `
    <div class="sum">
      <div>To receive<b>${money(totals.to_receive)}</b>${totals.receive_count} people</div>
      <div>To pay<b>${money(totals.to_pay)}</b>${totals.pay_count} people</div>
      <div>Net<b>${esc(balanceWords(totals.net))}</b>${totals.accounts} accounts</div>
    </div>
    <table><thead><tr><th>Name</th><th>Phone</th>
      ${dated ? '<th class="n">Opening</th><th class="n">To receive +</th><th class="n">Received −</th>' : ''}
      <th class="n">Balance</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No accounts</td></tr>'}</tbody></table>`;
  return page(shop, 'Ledger', esc([periodText(from, to), filterText].filter(Boolean).join(' · ')), body);
}

// One account's statement
export function ledgerStatementHtml(shop, st) {
  const a = st.account;
  const rows = st.entries.map((e) => `<tr><td>${esc(niceDate(e.date, false))}</td>
      <td>${esc(e.label)}${e.order_no ? ` · ${esc(e.order_no)}` : ''}${e.note ? `<div class="sub">${esc(e.note)}</div>` : ''}</td>
      <td class="n">${e.debit ? money(e.debit) : ''}</td><td class="n">${e.credit ? money(e.credit) : ''}</td>
      <td class="n">${esc(balanceWords(e.balance))}</td></tr>`).join('');
  const body = `
    <h2>${esc(a.name)}</h2>
    <div class="sub">${esc([a.phone, a.address].filter(Boolean).join(' · '))}</div>
    <div class="sum">
      <div>Opening<b>${esc(balanceWords(st.opening))}</b></div>
      <div>To receive +<b>${money(st.debits)}</b></div>
      <div>Received / to pay −<b>${money(st.credits)}</b></div>
      <div>Closing<b>${esc(balanceWords(st.closing))}</b></div>
    </div>
    <table><thead><tr><th>Date</th><th>Details</th><th class="n">To receive +</th><th class="n">Received −</th><th class="n">Balance</th></tr></thead>
    <tbody>
      ${st.from ? `<tr><td>${esc(niceDate(st.from, false))}</td><td>Opening balance</td><td></td><td></td><td class="n">${esc(balanceWords(st.opening))}</td></tr>` : ''}
      ${rows || '<tr><td colspan="5">No entries</td></tr>'}
      <tr class="b"><td></td><td>Total</td><td class="n">${money(st.debits)}</td><td class="n">${money(st.credits)}</td><td class="n">${esc(balanceWords(st.closing))}</td></tr>
    </tbody></table>`;
  return page(shop, 'Account statement', esc(periodText(st.from, st.to)), body);
}

export async function printLedgerHtml(html) {
  const desk = desktopBridge();
  if (desk) {
    const r = await desk.printHtml({ html, device: '', silent: false, copies: 1, paperMm: 0 });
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
  await Print.printAsync({ html });
}
