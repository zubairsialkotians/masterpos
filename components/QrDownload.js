import React, { useRef, useState } from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import Toast from 'react-native-toast-message';
import { Button, s } from './ui';
import { qrMatrix, qrSvg } from '../services/qr';
import { shareImage } from '../services/share';
import { paper as colors } from '../theme'; // QR card is always black on white

/*
  Shop settings → QR code link: a preview of the QR code and a button to save it as an image,
  to print on a table card, a poster, the counter…
    Desktop / web: a large PNG (1200 px, with the text under it) saved through the Save dialog.
    Phone: the image in the share sheet (Save image, WhatsApp, Drive…).
*/
export function QrDownload({ url, label, shopName }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const link = String(url || '').trim();
  const m = link ? qrMatrix(link) : null;
  const fileName = `QR-${shopName || 'shop'}`;

  const download = async () => {
    setBusy(true);
    try {
      if (Platform.OS === 'web') await downloadPng(link, label, fileName);
      else await shareImage(ref, fileName);
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Could not save the QR code', text2: e.message, visibilityTime: 6000 });
    } finally {
      setBusy(false);
    }
  };

  if (!link) return null;
  if (!m) return <Text style={[s.itemMeta, { color: colors.danger, marginBottom: 12 }]}>This link is too long for a QR code.</Text>;

  // Preview (also what the phone captures): plain views, dark runs per row, with a quiet zone
  const size = 200;
  const n = m.size + 4;
  const cell = size / n;
  return (
    <View style={st.wrap}>
      <View ref={ref} collapsable={false} style={st.card}>
        <View style={{ width: size, height: size, backgroundColor: '#fff' }}>
          {m.rows.map((runs, r) => runs.map(([c, len]) => (
            <View key={`${r}-${c}`} style={{ position: 'absolute', top: (r + 2) * cell, left: (c + 2) * cell, width: len * cell + 0.4, height: cell + 0.4, backgroundColor: '#000' }} />
          )))}
        </View>
        {!!label && <Text style={st.label}>{label}</Text>}
      </View>
      <Button testID="qr-download" title={Platform.OS === 'web' ? 'Download QR code' : 'Save / share QR code'} icon="download-outline"
        variant="outline" onPress={download} loading={busy} style={{ marginTop: 10, alignSelf: 'stretch' }} />
      <Text style={[s.itemMeta, { marginTop: 6, textAlign: 'center' }]}>
        Print it on table cards, posters or the counter. It opens the link above when scanned.
      </Text>
    </View>
  );
}

// Web / desktop: draw the QR (and the text under it) on a canvas and save it as a PNG
function downloadPng(link, label, fileName) {
  return new Promise((resolve, reject) => {
    const doc = globalThis.document;
    if (!doc) { reject(new Error('Not available here')); return; }
    const px = 1200;
    const textH = label ? 150 : 0;
    const img = new globalThis.Image();
    img.onload = () => {
      try {
        const canvas = doc.createElement('canvas');
        canvas.width = px;
        canvas.height = px + textH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, px, px);
        if (label) {
          ctx.fillStyle = '#000000';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          let size = 72;
          ctx.font = `bold ${size}px Arial, sans-serif`;
          while (ctx.measureText(label).width > px - 80 && size > 28) { size -= 4; ctx.font = `bold ${size}px Arial, sans-serif`; }
          ctx.fillText(label, px / 2, px + textH / 2 - 20);
        }
        const a = doc.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${String(fileName).replace(/[^A-Za-z0-9._-]+/g, '-')}.png`;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        resolve();
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error('Could not draw the QR code'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg(link, px))}`;
  });
}

const st = StyleSheet.create({
  wrap: { alignItems: 'center', marginBottom: 14 },
  card: { backgroundColor: '#fff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  label: { fontWeight: '800', color: '#000', marginTop: 8, fontSize: 16, maxWidth: 220, textAlign: 'center' },
});
