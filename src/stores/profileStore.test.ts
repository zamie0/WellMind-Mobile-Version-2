import { beforeEach, describe, expect, it } from 'vitest';
import { useProfileStore } from './profileStore';
import { useWellMindStore } from './wellmindStore';
import { useMindBuddyChatStore } from './mindBuddyChatStore';
import { scopedStorage, getActiveProfileId } from '@/services/storage/profileStorage';
import { deactivateProfileData } from '@/services/storage/profileSession';

const resetProfiles = () => {
  deactivateProfileData();
  useProfileStore.setState({ profiles: [], lastProfileId: null, activeProfileId: null });
};

describe('local profiles and data isolation', () => {
  beforeEach(() => {
    resetProfiles();
  });

  it('creates and unlocks a profile without a server', async () => {
    const profile = await useProfileStore.getState().createProfile('Aina');
    expect(useProfileStore.getState().activeProfileId).toBe(profile.id);
    expect(getActiveProfileId()).toBe(profile.id);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps mood, journal, MindBuddy and raw data separate per profile', async () => {
    const store = useProfileStore.getState();
    const a = await store.createProfile('Profile A');
    useWellMindStore.getState().addMoodEntry('happy', 'A note');
    useWellMindStore.getState().addJournalEntry('A private journal');
    useMindBuddyChatStore.getState().addMessage({ id: '1', content: 'hello from A', sender: 'user', timestamp: new Date() });
    scopedStorage.set('wellmind-assessments', '[{"id":"phq9"}]');

    useProfileStore.getState().lock();
    expect(useWellMindStore.getState().moodEntries).toHaveLength(0);

    await useProfileStore.getState().createProfile('Profile B');
    expect(useWellMindStore.getState().moodEntries).toHaveLength(0);
    expect(useWellMindStore.getState().journalEntries).toHaveLength(0);
    expect(useMindBuddyChatStore.getState().messages).toHaveLength(0);
    expect(scopedStorage.get('wellmind-assessments')).toBeNull();

    useProfileStore.getState().lock();
    const result = await useProfileStore.getState().unlock(a.id);
    expect(result.ok).toBe(true);
    expect(useWellMindStore.getState().moodEntries).toHaveLength(1);
    expect(useWellMindStore.getState().journalEntries[0].content).toBe('A private journal');
    expect(useMindBuddyChatStore.getState().messages[0].content).toBe('hello from A');
    expect(scopedStorage.get('wellmind-assessments')).toContain('phq9');
  });

  it('requires the correct PIN and locks out after repeated failures', async () => {
    const profile = await useProfileStore.getState().createProfile('Secure');
    expect(await useProfileStore.getState().setPin('246810')).toBe(true);
    useProfileStore.getState().lock();

    expect(await useProfileStore.getState().unlock(profile.id)).toEqual({ ok: false, reason: 'pin-required' });
    for (let i = 0; i < 4; i++) {
      expect(await useProfileStore.getState().unlock(profile.id, '000000')).toEqual({ ok: false, reason: 'wrong-pin' });
    }
    const locked = await useProfileStore.getState().unlock(profile.id, '000000');
    expect(locked.ok).toBe(false);
    expect(locked).toMatchObject({ reason: 'locked' });
    // Even the right PIN is refused while locked out.
    expect(await useProfileStore.getState().unlock(profile.id, '246810')).toMatchObject({ ok: false, reason: 'locked' });

    useProfileStore.setState((s) => ({
      profiles: s.profiles.map((p) => (p.id === profile.id ? { ...p, lockedUntil: Date.now() - 1 } : p)),
    }));
    expect(await useProfileStore.getState().unlock(profile.id, '246810')).toEqual({ ok: true });
  });

  it('deleting a profile removes all of its stored data', async () => {
    const profile = await useProfileStore.getState().createProfile('Temp');
    useWellMindStore.getState().addMoodEntry('sad');
    expect(Object.keys(localStorage).some((k) => k.startsWith(`wm:${profile.id}:`))).toBe(true);
    useProfileStore.getState().deleteProfile(profile.id);
    expect(Object.keys(localStorage).some((k) => k.startsWith(`wm:${profile.id}:`))).toBe(false);
    expect(useProfileStore.getState().profiles).toHaveLength(0);
  });

  it('migrates data from the old online version into the first profile', async () => {
    localStorage.setItem(
      'wellmind-storage',
      JSON.stringify({ state: { moodEntries: [{ id: 'old', emotion: 'neutral', timestamp: new Date().toISOString() }] }, version: 2 }),
    );
    localStorage.setItem('wellmind-auth', '{"legacy":true}');
    await useProfileStore.getState().createProfile('Returning user');
    expect(useWellMindStore.getState().moodEntries.map((m) => m.id)).toContain('old');
    expect(localStorage.getItem('wellmind-storage')).toBeNull();
    expect(localStorage.getItem('wellmind-auth')).toBeNull();
  });
});
