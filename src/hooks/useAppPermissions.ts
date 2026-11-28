import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Runtime permissions used by the offline app. Camera / microphone / photos were only needed
 * for the removed online counselor calls and chat attachments.
 */
export type PermissionType = 'notifications';

type PermissionState = 'granted' | 'denied' | 'prompt';

export interface PermissionStatus {
  notifications: PermissionState;
}

const PERMISSION_STATUS_KEY = 'wellmind_permissions_requested';

const normalize = (state: string | undefined): PermissionState => {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'prompt';
};

const checkNotifications = async (): Promise<PermissionState> => {
  if (Capacitor.isNativePlatform()) {
    const result = await LocalNotifications.checkPermissions();
    return normalize(result.display);
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  return Notification.permission === 'default' ? 'prompt' : normalize(Notification.permission);
};

const requestNotifications = async (): Promise<PermissionState> => {
  if (Capacitor.isNativePlatform()) {
    const result = await LocalNotifications.requestPermissions();
    return normalize(result.display);
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  if (Notification.permission === 'default') {
    return normalize(await Notification.requestPermission());
  }
  return normalize(Notification.permission);
};

export const useAppPermissions = () => {
  const [permissions, setPermissions] = useState<PermissionStatus>({ notifications: 'prompt' });
  const [isFirstLaunch, setIsFirstLaunch] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      let alreadyAsked = false;
      try {
        alreadyAsked = localStorage.getItem(PERMISSION_STATUS_KEY) === 'true';
      } catch {
        alreadyAsked = true;
      }
      try {
        const notifications = await checkNotifications();
        if (cancelled) return;
        setPermissions({ notifications });
        setIsFirstLaunch(!alreadyAsked && notifications === 'prompt');
      } catch {
        if (!cancelled) setIsFirstLaunch(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const requestPermissions = useCallback(async (types: PermissionType[] = ['notifications']) => {
    const next: PermissionStatus = { ...permissions };
    if (types.includes('notifications')) {
      try {
        next.notifications = await requestNotifications();
      } catch {
        next.notifications = 'denied';
      }
    }
    setPermissions(next);
    try {
      localStorage.setItem(PERMISSION_STATUS_KEY, 'true');
    } catch {
      // ignore
    }
    setIsFirstLaunch(false);
    return next;
  }, [permissions]);

  /** "Skip for now" / close: remember the choice so the prompt does not reappear every launch. */
  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(PERMISSION_STATUS_KEY, 'true');
    } catch {
      // ignore
    }
    setIsFirstLaunch(false);
  }, []);

  return { permissions, isFirstLaunch, requestPermissions, dismiss };
};

export default useAppPermissions;
