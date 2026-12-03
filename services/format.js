// Money, quantities and date ranges shared by every screen

let currency = 'Rs';
export function setCurrency(c) { currency = c || 'Rs'; }
export function currencySymbol() { return currency; }

export function money(v) {
  const n = Number(v) || 0;
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}${currency} ${s}`;
}

export function qty(v) {
  const n = Number(v) || 0;
  return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

const pad = (n) => String(n).padStart(2, '0');

/*
  Pakistan time (UTC+5, no daylight saving) for every date and time the app makes, whatever timezone the
  phone or computer is set to. The server saves and shows Pakistan time too.
*/
const PK_MS = 5 * 3600 * 1000;
const pk = (d) => new Date((d ? d.getTime() : Date.now()) + PK_MS); // read with getUTC…

// Date → "2026-11-13" in Pakistan
export function ymd(d = new Date()) {
  const p = pk(d);
  return `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}-${pad(p.getUTCDate())}`;
}
// Date → "2026-11-13 14:05:00" in Pakistan (how the server saves times)
export function pkDateTime(d = new Date()) {
  const p = pk(d);
  return `${ymd(d)} ${pad(p.getUTCHours())}:${pad(p.getUTCMinutes())}:${pad(p.getUTCSeconds())}`;
}
// The moment Pakistan's day y-m-day starts (m 0-based; overflow is fine, e.g. day 0 = last day of the month before)
const pkDayStart = (y, m, day) => new Date(Date.UTC(y, m, day) - PK_MS);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-11-13 14:05:00" → "13 Nov 2026, 2:05 PM"; date-only strings drop the time
export function niceDate(s, withTime = true) {
  if (!s) return '';
  const [d, t] = String(s).split(' ');
  const [y, m, day] = d.split('-').map(Number);
  let out = `${day} ${MONTHS[(m || 1) - 1]} ${y}`;
  if (withTime && t) {
    const [h, min] = t.split(':').map(Number);
    out += `, ${((h + 11) % 12) + 1}:${pad(min)} ${h >= 12 ? 'PM' : 'AM'}`;
  }
  return out;
}

export function isYmd(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s).getTime());
}

export const RANGE_PRESETS = ['today', 'yesterday', 'week', 'month', 'last_month', 'year', 'all'];

export const RANGE_LABELS = {
  today: 'Today', yesterday: 'Yesterday', week: 'Last 7 days', month: 'This month',
  last_month: 'Last month', year: 'This year', all: 'All time', custom: 'Custom',
};

// → { key, from, to } with from/to as YYYY-MM-DD ('' = open)
export function rangeFor(key, custom = {}) {
  const now = new Date();
  const today = ymd(now);
  const p = pk(now);
  const y = p.getUTCFullYear();
  const m = p.getUTCMonth();
  const back = (days) => ymd(new Date(now.getTime() - days * 86400000));
  switch (key) {
    case 'today': return { key, from: today, to: today };
    case 'yesterday': return { key, from: back(1), to: back(1) };
    case 'week': return { key, from: back(6), to: today };
    case 'month': return { key, from: ymd(pkDayStart(y, m, 1)), to: today };
    case 'last_month': return {
      key,
      from: ymd(pkDayStart(y, m - 1, 1)),
      to: ymd(pkDayStart(y, m, 0)),
    };
    case 'year': return { key, from: `${y}-01-01`, to: today };
    case 'custom': return { key, from: custom.from || '', to: custom.to || '' };
    default: return { key: 'all', from: '', to: '' };
  }
}

export function rangeLabel(r) {
  if (r.key !== 'custom') return RANGE_LABELS[r.key];
  if (r.from && r.to) return `${niceDate(r.from, false)} – ${niceDate(r.to, false)}`;
  return 'Custom';
}

export const ROLE_LABELS = { owner: 'Owner', branch: 'Branch admin', kitchen: 'Kitchen', rider: 'Rider', cashier: 'Cashier', customer: 'Customer' };

// Weight/volume in friendly units: 0.25 kg → "250 g", 1.5 kg → "1.5 kg", 0.5 litre → "500 ml"
export function qtyLabel(q, unit) {
  const n = Number(q) || 0;
  if (unit === 'kg' && n < 1) return `${Math.round(n * 1000)} g`;
  if (unit === 'litre' && n < 1) return `${Math.round(n * 1000)} ml`;
  if (unit === 'g' && n >= 1000) return `${qty(n / 1000)} kg`;
  if (unit === 'ml' && n >= 1000) return `${qty(n / 1000)} litre`;
  if (unit === 'pcs') return `${qty(n)} ${n === 1 ? 'pc' : 'pcs'}`;
  return `${qty(n)} ${unit}`;
}

// "Rs 480 / kg"
export function perUnit(price, unit) {
  return `${money(price)} / ${unit === 'pcs' ? 'pc' : unit}`;
}

export const STATUS_LABELS = {
  pending: 'Pending', confirmed: 'Confirmed', ready_for_delivery: 'Ready for delivery', out_for_delivery: 'On the way', ready: 'Ready for pickup',
  delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
};

// How an order is paid, in one line (lists, totals, bills)
export const cashLabel = (fulfilment) => `Cash ${fulfilment === 'pickup' ? 'at pickup' : 'on delivery'}`;
export function paymentLabel(o) {
  return o.payment_method && o.payment_method !== 'cod' ? (o.payment_name || 'Online payment') : cashLabel(o.fulfilment);
}
