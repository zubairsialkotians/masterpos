import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

/*
  Scan a barcode / QR with the phone's camera (expo-camera). Shows a button; tapping it opens the camera,
  the first code read is passed to onCode and the camera closes.
  An app built before expo-camera was added has no camera module: the button is simply not shown.
*/
const hasCamera = !!requireOptionalNativeModule('ExpoCamera');
const cam = hasCamera ? require('expo-camera') : null;
const TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'codabar', 'qr', 'datamatrix'];

export const canScanWithCamera = hasCamera;

// inline: just an icon (inside a search box)
// keepOpen: the camera stays open to scan one item after another (order page); ✕ closes it
export function ScanButton({ onCode, style, testID, inline, keepOpen }) {
  const [open, setOpen] = useState(false);
  if (!hasCamera) return null;
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={inline ? [{ paddingHorizontal: 4 }, style] : [st.btn, style]} hitSlop={8} testID={testID} accessibilityLabel="Scan barcode with camera">
        <Ionicons name="scan-outline" size={22} color={inline ? colors.primary : '#fff'} />
      </TouchableOpacity>
      {open && <CameraScanner keepOpen={keepOpen} onCode={(c) => { if (!keepOpen) setOpen(false); const r = onCode(c); Promise.resolve(r).then((x) => { if (x?.close) setOpen(false); }); return r; }} onClose={() => setOpen(false)} />}
    </>
  );
}

export function CameraScanner({ onCode, onClose, keepOpen }) {
  const [last, setLast] = useState(null);
  const [perm, requestPerm] = cam.useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const done = useRef(false);
  const seen = useRef({ code: '', at: 0 });
  useEffect(() => { if (perm && !perm.granted && perm.canAskAgain) requestPerm(); }, [perm?.granted]); // eslint-disable-line react-hooks/exhaustive-deps
  const read = ({ data }) => {
    const code = String(data || '').trim();
    if (!code || done.current) return;
    if (keepOpen) {
      // The same barcode stays in view: count it once, again only after 2 seconds
      const now = Date.now();
      if (code === seen.current.code && now - seen.current.at < 2000) return;
      seen.current = { code, at: now };
      setLast({ ok: true, text: code });
      Promise.resolve(onCode(code)).then((r) => r?.text && setLast(r));
      return;
    }
    done.current = true;
    onCode(code);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={st.back}>
        {perm?.granted ? (
          <cam.CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: TYPES }} onBarcodeScanned={read} />
        ) : (
          <View style={st.center}>
            <Ionicons name="camera-outline" size={48} color="#fff" />
            <Text style={st.msg}>{perm && !perm.canAskAgain ? 'Allow the camera in the phone settings to scan barcodes.' : 'Allow the camera to scan barcodes.'}</Text>
            <TouchableOpacity style={st.allow} onPress={() => (perm && !perm.canAskAgain ? Linking.openSettings() : requestPerm())}>
              <Text style={{ color: '#000', fontWeight: '800' }}>{perm && !perm.canAskAgain ? 'Open settings' : 'Allow camera'}</Text>
            </TouchableOpacity>
          </View>
        )}
        {perm?.granted && <View pointerEvents="none" style={st.frame}><View style={st.box} /><Text style={st.tip}>Point the camera at the barcode</Text>{keepOpen && !!last && <Text style={[st.last, !last.ok && { color: '#FF8A80' }]}>{last.ok ? '✓ ' : '✕ '}{last.text}</Text>}</View>}
        <View style={st.top}>
          <TouchableOpacity onPress={onClose} style={st.round} hitSlop={10}><Ionicons name="close" size={26} color="#fff" /></TouchableOpacity>
          {perm?.granted && <TouchableOpacity onPress={() => setTorch((x) => !x)} style={st.round} hitSlop={10}><Ionicons name={torch ? 'flash' : 'flash-outline'} size={22} color="#fff" /></TouchableOpacity>}
        </View>
      </View>
    </Modal>
  );
}

export const st = StyleSheet.create({
  btn: { width: 50, height: 50, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  back: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 },
  msg: { color: '#fff', fontSize: 16, textAlign: 'center', fontWeight: '600' },
  allow: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 22 },
  frame: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  box: { width: '78%', maxWidth: 420, aspectRatio: 1.7, borderWidth: 3, borderColor: '#fff', borderRadius: 16 },
  tip: { color: '#fff', marginTop: 16, fontWeight: '700', fontSize: 15, textShadowColor: '#000', textShadowRadius: 6 },
  top: { position: 'absolute', top: 44, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  last: { color: '#7CFC9A', marginTop: 8, fontWeight: '800', fontSize: 15, textShadowColor: '#000', textShadowRadius: 6 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
});
