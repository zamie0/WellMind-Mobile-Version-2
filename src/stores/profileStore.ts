import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createId } from '@/lib/id';
import { hashPin, isValidPin, lockoutDelayMs, verifyPin, type PinRecord } from '@/services/security/pin';
import { hasLegacyData, migrateLegacyData, removeProfileData } from '@/services/storage/profileStorage';
import { activateProfileData, deactivateProfileData } from '@/services/storage/profileSession';

/**
 * Local, offline profiles. Replaces the former server login (email/password + MongoDB).
 * Everything stays on the device; each profile's data lives in its own storage namespace.
 */
export interface LocalProfile {
  id: string;
  name: string;
  avatar?: string;
  createdAt: string;
  onboardingCompleted: boolean;
  /** Whether the first-run "set up a PIN" screen has already been shown. */
  pinPromptSeen: boolean;
  pin: PinRecord | null;
  failedPinAttempts: number;
  lockedUntil: number | null;
}

export type UnlockResult =
  | { ok: true }
  | { ok: false; reason: 'wrong-pin' | 'locked' | 'not-found' | 'pin-required'; retryAfterMs?: number };

interface ProfileState {
  profiles: LocalProfile[];
  lastProfileId: string | null;
  /** Unlocked profile for this app session. Never persisted: a restart always re-locks. */
  activeProfileId: string | null;

  createProfile: (name: string) => Promise<LocalProfile>;
  unlock: (profileId: string, pin?: string) => Promise<UnlockResult>;
  lock: () => void;
  setPin: (pin: string) => Promise<boolean>;
  removePin: () => void;
  updateProfile: (updates: Partial<Pick<LocalProfile, 'name' | 'avatar' | 'onboardingCompleted' | 'pinPromptSeen'>>) => void;
  deleteProfile: (profileId: string) => void;
  getActiveProfile: () => LocalProfile | null;
}

const patchProfile = (profiles: LocalProfile[], id: string, patch: Partial<LocalProfile>) =>
  profiles.map((p) => (p.id === id ? { ...p, ...patch } : p));

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      profiles: [],
      lastProfileId: null,
      activeProfileId: null,

      createProfile: async (name) => {
        const cleanName = name.trim().slice(0, 80) || 'Friend';
        const profile: LocalProfile = {
          id: createId(),
          name: cleanName,
          createdAt: new Date().toISOString(),
          onboardingCompleted: false,
          pinPromptSeen: false,
          pin: null,
          failedPinAttempts: 0,
          lockedUntil: null,
        };
        const isFirstProfile = get().profiles.length === 0;
        if (isFirstProfile && hasLegacyData()) {
          // Bring data from the previous online version into the first local profile.
          migrateLegacyData(profile.id);
        }
        set((state) => ({ profiles: [...state.profiles, profile] }));
        await activateProfileData(profile.id);
        set({ activeProfileId: profile.id, lastProfileId: profile.id });
        return profile;
      },

      unlock: async (profileId, pin) => {
        const profile = get().profiles.find((p) => p.id === profileId);
        if (!profile) return { ok: false, reason: 'not-found' };

        if (profile.pin) {
          const now = Date.now();
          if (profile.lockedUntil && profile.lockedUntil > now) {
            return { ok: false, reason: 'locked', retryAfterMs: profile.lockedUntil - now };
          }
          if (!pin) return { ok: false, reason: 'pin-required' };
          const valid = await verifyPin(pin, profile.pin);
          if (!valid) {
            const failed = profile.failedPinAttempts + 1;
            const delay = lockoutDelayMs(failed);
            set((state) => ({
              profiles: patchProfile(state.profiles, profileId, {
                failedPinAttempts: failed,
                lockedUntil: delay > 0 ? Date.now() + delay : null,
              }),
            }));
            return delay > 0
              ? { ok: false, reason: 'locked', retryAfterMs: delay }
              : { ok: false, reason: 'wrong-pin' };
          }
        }

        set((state) => ({
          profiles: patchProfile(state.profiles, profileId, { failedPinAttempts: 0, lockedUntil: null }),
        }));
        await activateProfileData(profileId);
        set({ activeProfileId: profileId, lastProfileId: profileId });
        return { ok: true };
      },

      lock: () => {
        deactivateProfileData();
        set({ activeProfileId: null });
      },

      setPin: async (pin) => {
        const id = get().activeProfileId;
        if (!id || !isValidPin(pin)) return false;
        const record = await hashPin(pin);
        set((state) => ({
          profiles: patchProfile(state.profiles, id, {
            pin: record,
            pinPromptSeen: true,
            failedPinAttempts: 0,
            lockedUntil: null,
          }),
        }));
        return true;
      },

      removePin: () => {
        const id = get().activeProfileId;
        if (!id) return;
        set((state) => ({ profiles: patchProfile(state.profiles, id, { pin: null, failedPinAttempts: 0, lockedUntil: null }) }));
      },

      updateProfile: (updates) => {
        const id = get().activeProfileId;
        if (!id) return;
        set((state) => ({ profiles: patchProfile(state.profiles, id, updates) }));
      },

      deleteProfile: (profileId) => {
        if (get().activeProfileId === profileId) get().lock();
        removeProfileData(profileId);
        set((state) => ({
          profiles: state.profiles.filter((p) => p.id !== profileId),
          lastProfileId: state.lastProfileId === profileId ? null : state.lastProfileId,
        }));
      },

      getActiveProfile: () => {
        const { profiles, activeProfileId } = get();
        return profiles.find((p) => p.id === activeProfileId) ?? null;
      },
    }),
    {
      name: 'wellmind-profiles-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ profiles: state.profiles, lastProfileId: state.lastProfileId }),
    },
  ),
);

/** Hook returning the unlocked profile (or null). */
export const useActiveProfile = () =>
  useProfileStore((state) => state.profiles.find((p) => p.id === state.activeProfileId) ?? null);
