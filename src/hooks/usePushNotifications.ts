import { useCallback, useEffect, useState } from 'react';

export interface NotificationPrefs {
  workoutReminders: boolean;
  hydrationAlerts: boolean;
  milestoneAlerts: boolean;
  reminderTime: string;
}

const PREFS_KEY = 'stridepulse_notif_prefs_v1';

const DEFAULT_PREFS: NotificationPrefs = {
  workoutReminders: true,
  hydrationAlerts: true,
  milestoneAlerts: true,
  reminderTime: '07:30',
};

export function usePushNotifications() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : 'denied'
  );
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  const requestPermission = useCallback(async () => {
    if (!supported) return 'denied' as NotificationPermission;
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, [supported]);

  const sendNotification = useCallback(
    async (title: string, body: string) => {
      if (!supported || permission !== 'granted') return false;
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.showNotification(title, {
              body,
              icon: './pwa-192x192.png',
              badge: './pwa-192x192.png',
            });
            return true;
          }
        }
        new Notification(title, { body, icon: './pwa-192x192.png' });
        return true;
      } catch {
        return false;
      }
    },
    [permission, supported]
  );

  return {
    supported,
    permission,
    prefs,
    setPrefs,
    requestPermission,
    sendNotification,
  };
}
