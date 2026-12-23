import { Alert, Platform } from 'react-native';
import { t } from './i18n';

// Alert.alert has no buttons on web; fall back to window.confirm there
export function confirmAction(title, message, confirmText = 'OK', destructive = false) {
  title = t(title); message = t(message); confirmText = t(confirmText);
  if (Platform.OS === 'web') {
    const ok = window.confirm(`${title}\n\n${message || ''}`);
    // Desktop app on Windows: the confirm box can leave the page without the keyboard; take it back
    window.desktop?.refocus?.();
    return Promise.resolve(ok);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: t('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
