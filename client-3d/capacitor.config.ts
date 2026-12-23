import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.studyhub.app',
  appName: 'bervic Study Center',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
