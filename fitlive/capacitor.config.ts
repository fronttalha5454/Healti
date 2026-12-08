import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fitlive.app',
  appName: 'FitLive',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  backgroundColor: '#0a1030',
};

export default config;
