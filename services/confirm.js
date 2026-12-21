import { Alert, Platform } from 'react-native';

// Alert.alert has no buttons on web; fall back to window.confirm there
export function confirmAction(title, message, confirmText = 'OK', destructive = false) {
  if (Platform.OS === 'web') {
    const ok = window.confirm(`${title}\n\n${message || ''}`);
    // Desktop app on Windows: the confirm box can leave the page without the keyboard; take it back
    window.desktop?.refocus?.();
    return Promise.resolve(ok);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
