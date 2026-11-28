import { useEffect } from 'react';
import { useProfileStore } from '@/stores/profileStore';

/** Re-lock a PIN-protected profile after the app has been in the background this long. */
export const AUTO_LOCK_AFTER_MS = 60_000;

export const useAutoLock = () => {
  useEffect(() => {
    let hiddenAt: number | null = null;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const { getActiveProfile, lock } = useProfileStore.getState();
      const profile = getActiveProfile();
      if (hiddenAt && profile?.pin && Date.now() - hiddenAt >= AUTO_LOCK_AFTER_MS) {
        lock();
      }
      hiddenAt = null;
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);
};
