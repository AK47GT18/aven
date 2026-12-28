"use client";

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LocalNotifications?: {
      checkPermissions: () => Promise<{ display: string }>;
      requestPermissions: () => Promise<{ display: string }>;
      schedule: (opts: {
        notifications: Array<{
          id: number;
          title: string;
          body: string;
          smallIcon?: string;
          extra?: Record<string, unknown>;
        }>;
      }) => Promise<void>;
    };
  };
}

function getCap(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { Capacitor?: CapacitorGlobal };
  return w.Capacitor ?? null;
}

export async function getMobileNotificationPermission(): Promise<
  "granted" | "denied" | "default" | "unsupported"
> {
  if (typeof window === "undefined") return "default";
  const cap = getCap();
  const localNotif = cap?.Plugins?.LocalNotifications;

  if (cap?.isNativePlatform?.() && localNotif) {
    try {
      const res = await localNotif.checkPermissions();
      if (res.display === "granted") return "granted";
      if (res.display === "denied") return "denied";
      return "default";
    } catch {
      return "default";
    }
  }

  if (!("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestMobileNotificationPermission(): Promise<
  "granted" | "denied" | "default" | "unsupported"
> {
  if (typeof window === "undefined") return "unsupported";
  const cap = getCap();
  const localNotif = cap?.Plugins?.LocalNotifications;

  if (cap?.isNativePlatform?.() && localNotif) {
    try {
      const res = await localNotif.requestPermissions();
      return res.display === "granted" ? "granted" : "denied";
    } catch {
      return "denied";
    }
  }

  if (!("Notification" in window)) return "unsupported";
  return Notification.requestPermission();
}

export async function showMobileNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<void> {
  if (typeof window === "undefined") return;
  const cap = getCap();
  const localNotif = cap?.Plugins?.LocalNotifications;

  if (cap?.isNativePlatform?.() && localNotif) {
    try {
      await localNotif.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2_000_000_000),
            title: opts.title,
            body: opts.body,
            smallIcon: "ic_launcher",
            extra: { url: opts.url || "/notifications" },
          },
        ],
      });
      return;
    } catch {
      // Fall through to web notification
    }
  }

  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  if (reg) {
    await reg.showNotification(opts.title, {
      body: opts.body,
      icon: "/images/aven-logo.jpg",
      badge: "/icon.svg",
      data: { url: opts.url || "/notifications" },
      tag: opts.tag || "aven-alert",
    });
  } else {
    new Notification(opts.title, {
      body: opts.body,
      icon: "/images/aven-logo.jpg",
    });
  }
}
