import type { CapacitorConfig } from '@capacitor/cli';

/**
 * WellMind offline edition. The web bundle (dist/) is packaged inside the APK and served by the
 * Capacitor WebView from https://localhost – no remote server URL is configured.
 */
const config: CapacitorConfig = {
  appId: 'com.zami.wellmind',
  appName: 'WellMind',
  webDir: 'dist',
};

export default config;
