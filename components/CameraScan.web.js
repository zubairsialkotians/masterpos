import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

/*
  Browser and desktop app: scan a barcode / QR with the computer's camera (webcam), read by ZXing in JavaScript
  (works on Windows too, where Chrome has no built-in barcode reader). First code read → onCode, camera closes.
  Needs a camera and a secure page (https / localhost / the desktop app); otherwise the button is not shown.
*/
export const canScanWithCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

// inline: just an icon (inside a search box)
// keepOpen: the camera stays open to scan one item after another (order page); ✕ closes it
export function ScanButton({ onCode, style, testID, inline, keepOpen }) {
  const [open, setOpen] = useState(false);
  if (!canScanWithCamera) return null;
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
  const video = useRef(null);
  const [error, setError] = useState('');
  const [cams, setCams] = useState([]);
  const [camId, setCamId] = useState(() => { try { return localStorage.getItem('scan_camera') || ''; } catch (_) { return ''; } });

  useEffect(() => {
    let controls = null;
    let stopped = false;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF, BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        const constraints = { video: camId ? { deviceId: { exact: camId } } : { facingMode: { ideal: 'environment' } }, audio: false };
        let done = false;
        let seen = { code: '', at: 0 };
        controls = await reader.decodeFromConstraints(constraints, video.current, (result, _err, c) => {
          if (!result || done) return;
          if (keepOpen) {
            // The same barcode stays in view: count it once, again only after 2 seconds
            const code = String(result.getText()).trim();
            const now = Date.now();
            if (code === seen.code && now - seen.at < 2000) return;
            seen = { code, at: now };
            setLast({ ok: true, text: code });
            Promise.resolve(onCode(code)).then((r) => r?.text && setLast(r));
            return;
          }
          done = true;
          c.stop();
          onCode(String(result.getText()).trim());
        });
        if (stopped) controls.stop();
        BrowserMultiFormatReader.listVideoInputDevices().then((l) => !stopped && setCams(l || [])).catch(() => {});
      } catch (e) {
        if (stopped) return;
        const name = e?.name || '';
        setError(name === 'NotAllowedError' ? 'Camera blocked. Allow the camera for this app, then try again.'
          : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'No camera found on this computer.'
          : name === 'NotReadableError' ? 'The camera is in use by another app.' : (e?.message || 'Could not start the camera.'));
      }
    })();
    return () => { stopped = true; try { controls?.stop(); } catch (_) {} };
  }, [camId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const nextCam = () => {
    if (cams.length < 2) return;
    const i = cams.findIndex((c) => c.deviceId === camId);
    const id = cams[(i + 1) % cams.length].deviceId;
    try { localStorage.setItem('scan_camera', id); } catch (_) {}
    setError('');
    setCamId(id);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.wrap}>
        <View style={st.panel}>
          {error ? (
            <View style={st.center}>
              <Ionicons name="videocam-off-outline" size={44} color="#fff" />
              <Text style={st.msg}>{error}</Text>
            </View>
          ) : (
            <>
              {React.createElement('video', { ref: video, muted: true, playsInline: true, autoPlay: true, style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } })}
              <View pointerEvents="none" style={st.frame}><View style={st.box} /><Text style={st.tip}>Hold the barcode in front of the camera</Text>{keepOpen && !!last && <Text style={[st.last, !last.ok && { color: '#FF8A80' }]}>{last.ok ? '✓ ' : '✕ '}{last.text}</Text>}</View>
            </>
          )}
          <View style={st.top}>
            <TouchableOpacity onPress={onClose} style={st.round}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
            {cams.length > 1 && <TouchableOpacity onPress={nextCam} style={st.round}><Ionicons name="camera-reverse-outline" size={22} color="#fff" /></TouchableOpacity>}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  btn: { width: 50, height: 50, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  wrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: { width: '100%', maxWidth: 640, aspectRatio: 4 / 3, maxHeight: '90%', backgroundColor: '#000', borderRadius: 18, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 },
  msg: { color: '#fff', fontSize: 16, textAlign: 'center', fontWeight: '600' },
  frame: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  box: { width: '75%', aspectRatio: 1.9, borderWidth: 3, borderColor: '#fff', borderRadius: 14 },
  tip: { color: '#fff', marginTop: 14, fontWeight: '700', fontSize: 15, textShadowColor: '#000', textShadowRadius: 6 },
  top: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  last: { color: '#7CFC9A', marginTop: 8, fontWeight: '800', fontSize: 15, textShadowColor: '#000', textShadowRadius: 6 },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
});
