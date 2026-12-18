import type { CapacitorConfig } from '@capacitor/cli'

export default {
  appId: 'app.fermentationlab.mobile',
  appName: 'Fermentation Lab',
  webDir: 'dist',
  android: { webContentsDebuggingEnabled: false },
} satisfies CapacitorConfig
