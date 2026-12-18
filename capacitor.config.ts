import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

const config: CapacitorConfig = {
  appId: 'app.zurea.mobile',
  appName: 'Zurea',
  webDir: 'dist',
  server: {
    // HTTPS scheme guarantees Secure Context for Web Crypto API (Vault AES-256-GCM) and IndexedDB
    androidScheme: 'https',
    // Allows connecting to self-hosted Zurea servers on local LAN via http://192.168.x.x:8080
    cleartext: true,
  },
  plugins: {
    Keyboard: {
      resize: KeyboardResize.Body,
      resizeOnFullScreen: true,
    },
  },
};

export default config;
