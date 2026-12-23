import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.studyhub.app',
  appName: 'bervic',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
