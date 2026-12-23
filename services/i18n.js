import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, I18nManager } from 'react-native';
import ur from '../i18n/ur';

/*
  App language (English / Urdu), chosen per device in Shop settings or My account. English is the default.
  The language is read once at start-up (index.js, before any screen loads); switching restarts the app.

  How text is translated: the app's Text / TextInput (components/i18nText.js) pass every string through t().
  t() looks the English up in the Urdu words: the defaults in i18n/ur.js, with the shop's own changes on top
  (Admin → Translations, saved on the server). Words with {0} {1}… match text with numbers / names in those places.
  Anything not in the list stays English.

  Urdu also turns the layout right-to-left: phones use I18nManager (takes effect after the restart),
  web / desktop wrap the app in an RTL locale (services/rtlRoot.web.js).
*/
const LANG_KEY = 'app_lang';
const CUSTOM_KEY = 'tr_ur_custom';

export let lang = 'en';
export let isRTL = false;
export const defaults = ur;
let custom = {}; // the shop's changes { english: urdu }

let exact = new Map();
let patterns = [];
let cache = new Map();

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function build() {
  exact = new Map();
  patterns = [];
  cache = new Map();
  const all = { ...ur, ...custom };
  Object.keys(all).forEach((en) => {
    const urdu = all[en];
    if (!urdu) return;
    if (!/\{\d+\}/.test(en)) { exact.set(en, urdu); return; }
    // "Order {0} placed" → /^Order (.+?) placed$/ ; needs real words around the gaps, not "{0} {1}"
    const literal = en.replace(/\{\d+\}/g, '');
    if ((literal.match(/[A-Za-z]/g) || []).length < 3) return;
    const order = [];
    const src = en.split(/(\{\d+\})/).map((part) => {
      const m = part.match(/^\{(\d+)\}$/);
      if (!m) return esc(part);
      order.push(Number(m[1]));
      return '([\\s\\S]+?)';
    }).join('');
    patterns.push({ re: new RegExp(`^${src}$`), order, urdu, weight: literal.length });
  });
  patterns.sort((a, b) => b.weight - a.weight);
}

// English text → Urdu (or the same text when there is no Urdu for it)
export function t(text) {
  if (lang !== 'ur' || typeof text !== 'string' || !text) return text;
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  const core = text.trim();
  let out = text;
  if (core && /[A-Za-z]/.test(core)) {
    let found = exact.get(core);
    if (found === undefined) {
      for (const p of patterns) {
        const m = p.re.exec(core);
        if (!m) continue;
        const vals = {};
        p.order.forEach((n, i) => { vals[n] = m[i + 1]; });
        // The filled-in parts are translated too ("3 · Pending")
        found = p.urdu.replace(/\{(\d+)\}/g, (_, n) => (vals[n] !== undefined ? t(vals[n]) : ''));
        break;
      }
    }
    if (found !== undefined) out = lead + found + trail;
  }
  if (cache.size > 5000) cache.clear();
  cache.set(text, out);
  return out;
}

export function customWords() { return { ...custom }; }

// The shop's changes (from the server); kept on the device so Urdu works offline and at start-up
export function setCustomWords(words, persist = true) {
  custom = words && typeof words === 'object' ? { ...words } : {};
  build();
  if (persist) {
    const raw = JSON.stringify(custom);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_KEY, raw);
    else AsyncStorage.setItem(CUSTOM_KEY, raw).catch(() => {});
  }
}

async function readKey(k) {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') return localStorage.getItem(k);
    return await AsyncStorage.getItem(k);
  } catch (_) {
    return null;
  }
}

// Start-up (index.js): the device's language and the saved shop changes, before any screen loads
export async function loadLanguage() {
  const saved = await readKey(LANG_KEY);
  lang = saved === 'ur' ? 'ur' : 'en';
  isRTL = lang === 'ur';
  if (lang === 'ur') {
    try { custom = JSON.parse((await readKey(CUSTOM_KEY)) || '{}') || {}; } catch (_) { custom = {}; }
    build();
  }
  if (Platform.OS !== 'web') {
    // Phones: the layout direction is applied by the system at launch; set it for this and the next launch
    try {
      I18nManager.allowRTL(isRTL);
      if (I18nManager.isRTL !== isRTL) I18nManager.forceRTL(isRTL);
    } catch (_) { /* old app version */ }
  } else if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
  }
  return lang;
}

export async function saveLanguage(next) {
  const v = next === 'ur' ? 'ur' : 'en';
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, v);
  else await AsyncStorage.setItem(LANG_KEY, v);
  if (Platform.OS !== 'web') {
    try { I18nManager.allowRTL(v === 'ur'); I18nManager.forceRTL(v === 'ur'); } catch (_) { /* old app version */ }
  }
}

// Icons that point a way (back, next, chevrons) face the other way in Urdu
const MIRROR = {
  'arrow-back': 'arrow-forward', 'arrow-forward': 'arrow-back', 'chevron-back': 'chevron-forward', 'chevron-forward': 'chevron-back',
  'chevron-back-outline': 'chevron-forward-outline', 'chevron-forward-outline': 'chevron-back-outline',
};
export const dirIcon = (name) => (isRTL && MIRROR[name]) || name;
