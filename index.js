import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { registerRootComponent } from 'expo';
import { applyThemeMode } from './theme';
import { loadThemeMode } from './services/themeMode';

/*
  The light / dark layout (Settings → Layout) must be set before any screen's styles are made,
  so the app itself is loaded only after the saved choice is read (a few milliseconds).
*/
let App = null;
function Root() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadThemeMode().then((mode) => {
      applyThemeMode(mode);
      App = require('./App').default;
      setReady(true);
    });
  }, []);
  if (!ready) return <View style={{ flex: 1 }} />;
  return <App />;
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
registerRootComponent(Root);
