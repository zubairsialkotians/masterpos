import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, BackHandler, DevSettings } from 'react-native';

/*
  Light / dark layout, chosen in Settings → Layout and kept on this device.
  The colours are set once at start-up (index.js), so switching restarts the app:
  web / desktop reload at once; on a phone the app closes (Android) and opens in the new layout next time.
*/
const KEY = 'theme_mode';

export async function loadThemeMode() {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
    return (await AsyncStorage.getItem(KEY)) === 'dark' ? 'dark' : 'light';
  } catch (_) {
    return 'light';
  }
}

export async function saveThemeMode(mode) {
  const v = mode === 'dark' ? 'dark' : 'light';
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(KEY, v);
  else await AsyncStorage.setItem(KEY, v);
}

// Restarts so the new colours load. Returns false when the user has to reopen the app themselves (iPhone).
export function restartForTheme() {
  if (Platform.OS === 'web') { window.location.reload(); return true; }
  if (__DEV__ && DevSettings?.reload) { DevSettings.reload(); return true; }
  if (Platform.OS === 'android') { BackHandler.exitApp(); return true; }
  return false;
}
