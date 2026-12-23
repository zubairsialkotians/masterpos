import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Modal, AppState, Platform, StyleSheet } from 'react-native';
import { Text } from './i18nText';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './ui';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import { locationState, askLocation, watchLocation, openLocationSettings } from '../services/location';
import { colors } from '../theme';

/*
  Riders (App.js): location must be allowed to use the app. Until it is, a screen asks for it and nothing else
  can be used. Then, while the app is open, the rider's position goes to the server once a minute,
  so customers see their rider on the map while the order is on the way.
  (The phone sends it while the app is open: riders keep the app open on deliveries.)
*/
const SEND_EVERY_MS = 60000; // once a minute

export function RiderTracker() {
  const { session, isRider } = useAuth();
  const on = !!session && !!isRider;
  const [state, setState] = useState('ok'); // see locationState()
  const [asking, setAsking] = useState(false);
  const last = useRef({ at: 0, point: null });
  const stopRef = useRef(null);

  const check = useCallback(async () => { if (on) setState(await locationState()); }, [on]);

  // Check now and whenever the app comes back (e.g. from Settings)
  useEffect(() => {
    if (!on) return undefined;
    check();
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') check(); });
    return () => sub.remove();
  }, [on, check]);

  // Allowed: follow the position and send it (at most once a minute), also when standing still
  useEffect(() => {
    if (!on || state !== 'ok') return undefined;
    let live = true;
    const send = (p, force = false) => {
      const now = Date.now();
      last.current.point = p;
      if (!force && now - last.current.at < SEND_EVERY_MS) return;
      last.current.at = now;
      api.riderLocation(p).catch(() => { /* no internet: the next point goes */ });
    };
    watchLocation((p) => send(p)).then((stop) => { if (live) stopRef.current = stop; else stop(); }).catch(() => check());
    const timer = setInterval(() => { if (last.current.point) send(last.current.point, true); }, SEND_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
      if (stopRef.current) { stopRef.current(); stopRef.current = null; }
    };
  }, [on, state, check]);

  if (!on || state === 'ok') return null;

  const allow = async () => {
    setAsking(true);
    try {
      const st = await askLocation();
      setState(st);
      if (st === 'denied' || st === 'off') openLocationSettings();
    } finally {
      setAsking(false);
    }
  };

  const text = {
    ask: 'Riders must share their location. Customers see where their order is while you deliver it.',
    denied: 'Location is blocked for this app. Open Settings → Permissions → Location and choose "Allow".',
    off: 'Location (GPS) is turned off on this phone. Turn it on to continue.',
    unavailable: 'Location needs the latest version of the app. Please update it.',
  }[state] || '';

  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View style={st.page}>
        <View style={st.icon}><Ionicons name="location" size={44} color={colors.onBrand} /></View>
        <Text style={st.title}>Allow your location</Text>
        <Text style={st.text}>{text}</Text>
        {state !== 'unavailable' && (
          <Button testID="rider-allow-location" title={state === 'ask' ? 'Allow location' : 'Open settings'} icon="navigate-outline"
            onPress={state === 'ask' ? allow : openLocationSettings} loading={asking} style={{ alignSelf: 'stretch', marginTop: 20 }} />
        )}
        <Button title="I've turned it on" variant="ghost" onPress={check} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        {Platform.OS !== 'web' && <Text style={st.note}>Keep the app open while delivering so your location stays up to date.</Text>}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 28 },
  icon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title: { fontSize: 22, fontWeight: '900', color: colors.heading, textAlign: 'center' },
  text: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  note: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 16 },
});
