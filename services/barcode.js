/*
  Barcodes for item labels.
  - Codes the app makes are EAN-13 starting with 2 (the range shops use for their own items, never a maker's code),
    so every scanner reads them and they never clash with a packet's printed barcode.
  - Any other code (a maker's EAN / UPC typed in, letters, short codes) is drawn as Code 128.
  bars(code) → { type, modules: [1,0,1,1,…] (1 = black), text } — drawn as SVG (print) or Views (preview).
*/

// EAN-13 check digit for 12 digits
export function eanCheck(d12) {
  const s = String(d12).split('').reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return String((10 - (s % 10)) % 10);
}
export const isEan13 = (c) => /^\d{13}$/.test(c) && eanCheck(c.slice(0, 12)) === c[12];

// A new shop code: 2 + 11 random digits + check digit
export function newStoreCode() {
  let d = '2';
  for (let i = 0; i < 11; i += 1) d += Math.floor(Math.random() * 10);
  return d + eanCheck(d);
}

// EAN-13 digit patterns: L (odd), R = L inverted, G = R reversed
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map((p) => p.split('').map((b) => (b === '1' ? '0' : '1')).join(''));
const G = R.map((p) => p.split('').reverse().join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function ean13(code) {
  const d = code.split('').map(Number);
  let m = '101';
  const par = PARITY[d[0]];
  for (let i = 1; i <= 6; i += 1) m += (par[i - 1] === 'L' ? L : G)[d[i]];
  m += '01010';
  for (let i = 7; i <= 12; i += 1) m += R[d[i]];
  m += '101';
  return m;
}

// Code 128 (set B: letters, digits, symbols). Patterns as bar/space widths.
const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
function code128(text) {
  const vals = [104]; // start B
  for (const ch of text) {
    const v = ch.charCodeAt(0) - 32;
    vals.push(v >= 0 && v < 95 ? v : 0);
  }
  const check = vals.reduce((a, v, i) => a + v * (i || 1), 0) % 103;
  vals.push(check, 106);
  let m = '';
  vals.forEach((v) => {
    C128[v].split('').forEach((w, i) => { m += (i % 2 ? '0' : '1').repeat(Number(w)); });
  });
  return m;
}

export function bars(raw) {
  const code = String(raw || '').trim();
  if (!code) return null;
  if (/^\d{12}$/.test(code)) return { type: 'ean13', modules: ean13(code + eanCheck(code)), text: code + eanCheck(code) };
  if (isEan13(code)) return { type: 'ean13', modules: ean13(code), text: code };
  return { type: 'code128', modules: code128(code), text: code };
}

// SVG of the bars (printed labels). Quiet zone of 10 modules each side.
export function barcodeSvg(code, { height = 40 } = {}) {
  const b = bars(code);
  if (!b) return '';
  const q = 10;
  const w = b.modules.length + q * 2;
  let rects = '';
  let i = 0;
  while (i < b.modules.length) {
    if (b.modules[i] === '1') {
      let j = i;
      while (j < b.modules.length && b.modules[j] === '1') j += 1;
      rects += `<rect x="${i + q}" y="0" width="${j - i}" height="${height}"/>`;
      i = j;
    } else i += 1;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges"><g fill="#000">${rects}</g></svg>`;
}
