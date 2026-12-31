"use client";

interface LocalNotificationsPlugin {
  checkPermissions: () => Promise<{ display: string }>;
  requestPermissions: () => Promise<{ display: string }>;
  createChannel?: (opts: {
    id: string;
    name: string;
    description?: string;
    importance?: number;
    visibility?: number;
    lights?: boolean;
    vibration?: boolean;
  }) => Promise<void>;
  schedule: (opts: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      channelId?: string;
      smallIcon?: string;
      largeIcon?: string;
      extra?: Record<string, unknown>;
    }>;
  }) => Promise<void>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LocalNotifications?: LocalNotificationsPlugin;
  };
}

function getCap(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { Capacitor?: CapacitorGlobal };
  return w.Capacitor ?? null;
}

function isAndroidWebView(): boolean {
  if (typeof window === "undefined") return false;
  const cap = getCap();
  if (cap?.isNativePlatform?.()) return true;
  return Boolean(cap?.Plugins?.LocalNotifications);
}

async function ensureAndroidChannel(localNotif: LocalNotificationsPlugin) {
  if (!localNotif.createChannel) return;
  await localNotif
    .createChannel({
      id: "aven_alerts",
      name: "Aven Malawi Job & Deadline Alerts",
      description: "Real-time new job openings and closing deadline reminders",
      importance: 5,
      visibility: 1,
      lights: true,
      vibration: true,
    })
    .catch(() => null);
}

export async function getMobileNotificationPermission(): Promise<
  "granted" | "denied" | "default" | "unsupported"
> {
  if (typeof window === "undefined") return "default";
  const cap = getCap();
  const localNotif = cap?.Plugins?.LocalNotifications;

  if (isAndroidWebView() && localNotif) {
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

  if (isAndroidWebView() && localNotif) {
    try {
      const res = await localNotif.requestPermissions();
      if (res.display === "granted") {
        await ensureAndroidChannel(localNotif);
        return "granted";
      }
      return "denied";
    } catch {
      return "denied";
    }
  }

  if (!("Notification" in window)) return "unsupported";
  return Notification.requestPermission();
}

let notifSeq = 1;

function nextNotifId(tag?: string): number {
  if (tag) {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
      hash = (hash * 31 + tag.charCodeAt(i)) | 0;
    }
    const positive = Math.abs(hash) % 1_900_000_000;
    if (positive > 0) return positive;
  }
  notifSeq = (notifSeq + 1) % 10000;
  return Math.floor((Date.now() % 1_000_000_000) + notifSeq);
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

  if (isAndroidWebView() && localNotif) {
    try {
      await ensureAndroidChannel(localNotif);
      await localNotif.schedule({
        notifications: [
          {
            id: nextNotifId(opts.tag),
            title: opts.title,
            body: opts.body,
            channelId: "aven_alerts",
            smallIcon: "ic_stat_aven",
            largeIcon: "ic_launcher",
            iconColor: "#16A34A",
            extra: { url: opts.url || "/notifications" },
          } as {
            id: number;
            title: string;
            body: string;
            channelId?: string;
            smallIcon?: string;
            largeIcon?: string;
            iconColor?: string;
            extra?: Record<string, unknown>;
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
