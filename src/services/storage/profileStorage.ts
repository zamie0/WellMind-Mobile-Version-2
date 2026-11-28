import type { StateStorage } from 'zustand/middleware';

/**
 * Profile-scoped persistence.
 *
 * Every piece of personal data (moods, journal, assessments, MindBuddy history, settings …) is
 * stored under a key namespaced by the active local profile id:
 *
 *   wm:<profileId>:<baseKey>
 *
 * While no profile is unlocked, reads return nothing and writes are ignored, so data can never
 * leak between profiles or be overwritten while switching.
 */

const PREFIX = 'wm';
let activeProfileId: string | null = null;

export const setActiveProfileId = (id: string | null) => {
  activeProfileId = id;
};

export const getActiveProfileId = () => activeProfileId;

export const profileKey = (profileId: string, baseKey: string) => `${PREFIX}:${profileId}:${baseKey}`;

const currentKey = (baseKey: string): string | null =>
  activeProfileId ? profileKey(activeProfileId, baseKey) : null;

const safeStorage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** Zustand-compatible storage that is scoped to the active profile. */
export const scopedStateStorage: StateStorage = {
  getItem: (name) => {
    const key = currentKey(name);
    return key ? safeStorage()?.getItem(key) ?? null : null;
  },
  setItem: (name, value) => {
    const key = currentKey(name);
    if (!key) return;
    safeStorage()?.setItem(key, value);
  },
  removeItem: (name) => {
    const key = currentKey(name);
    if (!key) return;
    safeStorage()?.removeItem(key);
  },
};

/** Simple key/value helpers for non-Zustand data (assessment history, trend records …). */
export const scopedStorage = {
  get(baseKey: string): string | null {
    return scopedStateStorage.getItem(baseKey) as string | null;
  },
  set(baseKey: string, value: string) {
    scopedStateStorage.setItem(baseKey, value);
  },
  remove(baseKey: string) {
    scopedStateStorage.removeItem(baseKey);
  },
  getJSON<T>(baseKey: string, fallback: T): T {
    const raw = this.get(baseKey);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  setJSON(baseKey: string, value: unknown) {
    this.set(baseKey, JSON.stringify(value));
  },
};

/** Removes every stored key belonging to a profile. */
export const removeProfileData = (profileId: string) => {
  const storage = safeStorage();
  if (!storage) return;
  const prefix = `${PREFIX}:${profileId}:`;
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  keys.forEach((key) => storage.removeItem(key));
};

/**
 * Keys written by the previous online version (single global namespace). They are migrated
 * into the first local profile created on a device, then removed.
 */
export const LEGACY_KEYS = [
  'wellmind-storage',
  'wellmind-mindbuddy-chat',
  'wellmind-settings',
  'wellmind-community',
  'wellmind-assessments',
  'mindbuddy_emotion_trend_history_v1',
] as const;

const OBSOLETE_KEYS = [
  'wellmind-auth',
  'wellmind-counselor-chat',
  'wellmind-counselor',
  'wellmind-e2e-keys-v1',
  'mindbuddy_escalation_state_v1',
  'wellmind-last-notify',
  'wellmind-health-connect-enabled',
];

export const hasLegacyData = () => {
  const storage = safeStorage();
  return Boolean(storage && LEGACY_KEYS.some((key) => storage.getItem(key) !== null));
};

/** Copies legacy global data into a profile namespace and deletes legacy/obsolete keys. */
export const migrateLegacyData = (profileId: string) => {
  const storage = safeStorage();
  if (!storage) return;
  for (const key of LEGACY_KEYS) {
    const value = storage.getItem(key);
    if (value !== null) {
      storage.setItem(profileKey(profileId, key), value);
      storage.removeItem(key);
    }
  }
  OBSOLETE_KEYS.forEach((key) => storage.removeItem(key));
};
