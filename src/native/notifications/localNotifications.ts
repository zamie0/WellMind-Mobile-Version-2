import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * On-device notifications only. The former FCM push registration (which sent device tokens to
 * the Render backend) has been removed.
 */
export const DAILY_REMINDER_ID = 1001;

const parseTime = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map((part) => Number(part));
  return {
    hour: Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 9,
    minute: Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0,
  };
};

/**
 * Schedules (or cancels) the repeating daily check-in reminder. Native Android only; in the
 * browser the in-app toast scheduler covers reminders while the app is open.
 * The notification text is generic and contains no personal data.
 */
export const syncDailyReminder = async (enabled: boolean, time: string): Promise<'scheduled' | 'cancelled' | 'unsupported' | 'denied'> => {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] });
    if (!enabled) return 'cancelled';

    const permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') return 'denied';

    const { hour, minute } = parseTime(time);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_REMINDER_ID,
          title: 'WellMind check-in',
          body: 'Take a moment to check in with yourself.',
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        },
      ],
    });
    return 'scheduled';
  } catch {
    return 'unsupported';
  }
};
