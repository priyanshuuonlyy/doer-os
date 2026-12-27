import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.doerweb.app',
  appName: 'Doer OS',
  webDir: 'dist',
  server: {
    url: 'https://doer.web.app',
    cleartext: true
  }
};

export default config;
