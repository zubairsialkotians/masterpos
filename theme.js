// Brand colour comes from .env (EXPO_PUBLIC_PRIMARY_COLOR) so each shop's copy of the app has its own look.
// brand = fills (buttons, chips, cart bar); primary = text/icons/borders on white.
// For a light brand (e.g. yellow) text on fills turns dark and primary uses EXPO_PUBLIC_ACCENT_COLOR or a darker shade.
const isHex = (v) => /^#[0-9a-fA-F]{6}$/.test(v || '');
// MasterPOS Desktop (built with EXPO_PUBLIC_DESKTOP=1): the desktop POS look, deep green on black
export const DESKTOP = process.env.EXPO_PUBLIC_DESKTOP === '1';
const brand = isHex(process.env.EXPO_PUBLIC_PRIMARY_COLOR) ? process.env.EXPO_PUBLIC_PRIMARY_COLOR : DESKTOP ? '#0e7a54' : '#7fd38b';

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(n >> 16) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
const lightBrand = luminance(brand) > 0.4;

// Mix the brand colour with white (amount 0–1) for soft backgrounds
function tint(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  const r = mix(n >> 16), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c * (1 - amount));
  const r = mix(n >> 16), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const primary = isHex(process.env.EXPO_PUBLIC_ACCENT_COLOR)
  ? process.env.EXPO_PUBLIC_ACCENT_COLOR
  : lightBrand ? shade(brand, 0.5) : brand;

// Desktop: neutral greys and near-black instead of the mint tints
const desk = DESKTOP ? {
  primarySoft: '#e6f3ee', black: '#0b0f0e', background: '#f2f5f4', border: '#e1e7e4',
  text: '#121815', muted: '#647069', faint: '#8a9891', shadow: '#0b0f0e',
} : {};

// MasterPOS: light green fills with deep green ink on a mint-white background
export const colors = {
  brand,
  onBrand: lightBrand ? '#0c3a20' : '#ffffff',
  // Icons / text on the black buttons (− / + steppers, cart bar): the brand when it is light, else white
  onBlack: lightBrand ? brand : '#ffffff',
  primary,
  primaryDark: shade(primary, 0.35),
  primarySoft: tint(brand, lightBrand ? 0.7 : 0.88),
  black: '#0c2316',
  // Titles and big numbers (same as black in the light layout; white in the dark one)
  heading: '#0c2316',
  surface: '#ffffff',
  // Second-level fill: image placeholders, selected options
  surface2: '#f1f3f5',
  // Text boxes
  inputBg: '#f7fbf8',
  background: '#f2f8f3',
  border: '#dcebdf',
  text: '#13261b',
  muted: '#5b7066',
  faint: '#93a69b',
  shadow: '#0c3a20',
  success: '#15803d',
  successSoft: '#e7f6ec',
  danger: '#c0392b',
  dangerSoft: '#fbe9e7',
  warning: '#b45309',
  warningSoft: '#fdf1e2',
  sale: '#e11d48',
  ...desk,
};
if (desk.black) colors.heading = desk.black;

export const statusColors = {
  pending:          { fg: '#b45309', bg: '#fdf1e2' },
  confirmed:        { fg: '#1d4ed8', bg: '#e8eefc' },
  ready_for_delivery: { fg: '#0f766e', bg: '#e0f4f1' },
  out_for_delivery: { fg: '#7c3aed', bg: '#f1eafe' },
  ready:            { fg: '#7c3aed', bg: '#f1eafe' },
  delivered:        { fg: '#15803d', bg: '#e7f6ec' },
  completed:        { fg: '#ffffff', bg: '#15803d' },
  cancelled:        { fg: '#c0392b', bg: '#fbe9e7' },
  active:           { fg: '#15803d', bg: '#e7f6ec' },
  inactive:         { fg: '#64748b', bg: '#eef1f5' },
};

// ---------- Light / dark layout (Settings → Layout) ----------
// Bills, QR codes and print previews always use the light colours: black on white paper.
export const paper = { ...colors };

// Dark layout: near-black background, dark cards, light text; the brand stays for buttons,
// text/icons use a brighter green so they read on black.
const darkColors = {
  onBlack: '#ffffff',
  primary: lightBrand ? brand : tint(brand, 0.35),
  primaryDark: lightBrand ? tint(brand, 0.35) : tint(brand, 0.55),
  primarySoft: '#183324',
  black: '#2a3430',
  heading: '#ffffff',
  surface: '#161c19',
  surface2: '#1f2723',
  inputBg: '#1b221f',
  background: '#0c100e',
  border: '#2b3530',
  text: '#eaf1ed',
  muted: '#9aa9a1',
  faint: '#66756d',
  shadow: '#000000',
  success: '#3ccf74',
  successSoft: '#12301f',
  danger: '#ff6b5e',
  dangerSoft: '#3a1714',
  warning: '#f0a040',
  warningSoft: '#3a2a12',
  sale: '#ff3b5c',
};
const darkStatus = {
  pending:          { fg: '#f0a040', bg: '#3a2a12' },
  confirmed:        { fg: '#7aa7ff', bg: '#16233f' },
  ready_for_delivery: { fg: '#3fd0bd', bg: '#0f2f2b' },
  out_for_delivery: { fg: '#b794ff', bg: '#2a1d47' },
  ready:            { fg: '#b794ff', bg: '#2a1d47' },
  delivered:        { fg: '#3ccf74', bg: '#12301f' },
  completed:        { fg: '#ffffff', bg: '#15803d' },
  cancelled:        { fg: '#ff6b5e', bg: '#3a1714' },
  active:           { fg: '#3ccf74', bg: '#12301f' },
  inactive:         { fg: '#9aa9a1', bg: '#232b27' },
};

export let themeMode = 'light';
// Called once at start-up (index.js), before any screen is loaded, so every style picks up these colours.
export function applyThemeMode(mode) {
  themeMode = mode === 'dark' ? 'dark' : 'light';
  if (themeMode === 'dark') {
    Object.assign(colors, darkColors);
    Object.assign(statusColors, darkStatus);
  }
}
