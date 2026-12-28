import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "mw.aven.app",
  appName: "Aven Malawi",
  webDir: "public",
  server: {
    url: "https://aven-theta-lemon.vercel.app",
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
