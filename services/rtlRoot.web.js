import React from 'react';
import { LocaleProvider } from 'react-native-web/dist/modules/useLocale';
import { isRTL, lang } from './i18n';

// Web / desktop: react-native-web lays the views out right-to-left inside an RTL locale (Urdu)
export function RtlRoot({ children }) {
  if (!isRTL) return children;
  return <LocaleProvider direction="rtl" locale={lang}>{children}</LocaleProvider>;
}
