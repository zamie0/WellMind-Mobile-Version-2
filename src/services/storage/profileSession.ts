import { useWellMindStore } from '@/stores/wellmindStore';
import { useMindBuddyChatStore } from '@/stores/mindBuddyChatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useCommunityStore } from '@/stores/communityStore';
import { setActiveProfileId } from './profileStorage';

/**
 * Stores whose persisted data belongs to a single profile. They use `skipHydration` and the
 * profile-scoped storage, and are re-hydrated whenever a profile is unlocked.
 */
interface ScopedStore {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setState: (state: any, replace: true) => void;
  getInitialState: () => unknown;
  persist: { rehydrate: () => Promise<void> | void };
}

const scopedStores: ScopedStore[] = [useWellMindStore, useMindBuddyChatStore, useSettingsStore, useCommunityStore];

const resetScopedStores = () => {
  // Writes are ignored while no profile is active, so this never overwrites saved data.
  scopedStores.forEach((store) => store.setState(store.getInitialState(), true));
};

export const activateProfileData = async (profileId: string) => {
  setActiveProfileId(null);
  resetScopedStores();
  setActiveProfileId(profileId);
  await Promise.all(scopedStores.map((store) => store.persist.rehydrate()));
};

export const deactivateProfileData = () => {
  setActiveProfileId(null);
  resetScopedStores();
};
