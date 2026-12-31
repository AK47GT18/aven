import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "mw.aven.app",
  appName: "Aven Malawi",
  webDir: "public",
  backgroundColor: "#FFFFFF",
  server: {
    url: "https://aven-theta-lemon.vercel.app",
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    LocalNotifications: {
      smallIcon: "ic_stat_aven",
      iconColor: "#16A34A",
    },
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#FFFFFF",
      showSpinner: false,
    },
  },
};

export default config;
