import { useWellMindStore } from '@/stores/wellmindStore';
import { useMindBuddyChatStore } from '@/stores/mindBuddyChatStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useCommunityStore } from '@/stores/communityStore';
import { scopedStorage } from './profileStorage';

/** Builds a plain JSON export of the active profile's data (unencrypted). */
export const buildProfileExport = (profileName: string) => {
  const wellness = useWellMindStore.getState();
  const community = useCommunityStore.getState();
  return {
    app: 'WellMind (offline edition)',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    profile: { name: profileName },
    moodEntries: wellness.moodEntries,
    journalEntries: wellness.journalEntries,
    currentStreak: wellness.currentStreak,
    weeklyPlan: wellness.weeklyPlan,
    pet: wellness.pet,
    calmCoins: wellness.calmCoins,
    badges: wellness.badges,
    assessments: scopedStorage.getJSON('wellmind-assessments', []),
    mindBuddyMessages: useMindBuddyChatStore.getState().messages,
    settings: {
      notifications: useSettingsStore.getState().notifications,
    },
    savedLists: {
      communities: community.joinedCommunities,
      volunteering: community.volunteerSignups,
      programs: community.enrolledPrograms,
      resources: community.savedResources,
      events: community.rsvpEvents,
      mentors: community.mentorRequests,
    },
  };
};
