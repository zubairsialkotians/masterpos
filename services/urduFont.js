import { StyleSheet } from 'react-native';
import * as Font from 'expo-font';
import { NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold } from '@expo-google-fonts/noto-nastaliq-urdu';

/*
  Urdu font: Noto Nastaliq Urdu, the traditional Urdu style (only loaded when the app is in Urdu). Text with Urdu letters uses it; English / numbers keep the
  normal font. Bold text (fontWeight 600+) uses the bold face.
*/
// Nastaliq is tall: lines need about 1.75 × the font size so the letters aren't cut off
const F = { regular: ['UrduNastaliq', NotoNastaliqUrdu_400Regular], bold: ['UrduNastaliqBold', NotoNastaliqUrdu_700Bold], lineHeight: 1.75 };
let loaded = false;

export async function loadUrduFont() {
  try {
    await Font.loadAsync({ [F.regular[0]]: F.regular[1], [F.bold[0]]: F.bold[1] });
    loaded = true;
  } catch (_) { loaded = false; } // falls back to the phone's own Urdu font
}

const URDU = /[؀-ۿ]/;
// Style to add to a Text showing `text` (null when it has no Urdu letters or the font isn't there)
export function urduStyle(text, style) {
  if (!loaded || typeof text !== 'string' || !URDU.test(text)) return null;
  const flat = StyleSheet.flatten(style) || {};
  const bold = Number(flat.fontWeight) >= 600 || flat.fontWeight === 'bold';
  const size = flat.fontSize || 14;
  return { fontFamily: (bold ? F.bold : F.regular)[0], fontWeight: 'normal', ...(flat.lineHeight ? {} : { lineHeight: Math.round(size * F.lineHeight) }) };
}
