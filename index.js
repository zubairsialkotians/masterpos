import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { registerRootComponent } from 'expo';
import { applyThemeMode } from './theme';
import { loadThemeMode } from './services/themeMode';
import { loadLanguage } from './services/i18n';
import { loadUrduFont } from './services/urduFont';
import { RtlRoot } from './services/rtlRoot';

/*
  The light / dark layout (Settings → Layout) and the language must be set before any screen's styles are made,
  so the app itself is loaded only after the saved choice is read (a few milliseconds).
*/
let App = null;
function Root() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Language (English / Urdu) too: the app's Text reads it when it loads
    Promise.all([loadThemeMode(), loadLanguage().then((l) => (l === 'ur' ? loadUrduFont() : null))]).then(([mode]) => {
      applyThemeMode(mode);
      App = require('./App').default;
      setReady(true);
    });
  }, []);
  if (!ready) return <View style={{ flex: 1 }} />;
  return <RtlRoot><App /></RtlRoot>;
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
registerRootComponent(Root);
