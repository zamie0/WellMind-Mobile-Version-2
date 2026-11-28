import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWellMindStore } from './wellmindStore';
import { activateProfileData, deactivateProfileData } from '@/services/storage/profileSession';

describe('mood check-in streak', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 2, 9, 0, 0));
    await activateProfileData('streak-test');
  });

  afterEach(() => {
    deactivateProfileData();
    vi.useRealTimers();
  });

  it('starts at 1 on the first check-in', () => {
    useWellMindStore.getState().addMoodEntry('happy');
    expect(useWellMindStore.getState().currentStreak).toBe(1);
  });

  it('does not double count several check-ins on the same day', () => {
    useWellMindStore.getState().addMoodEntry('happy');
    vi.setSystemTime(new Date(2026, 10, 2, 21, 0, 0));
    useWellMindStore.getState().addMoodEntry('neutral');
    expect(useWellMindStore.getState().currentStreak).toBe(1);
  });

  it('increments on consecutive calendar days, even less than 24h apart', () => {
    vi.setSystemTime(new Date(2026, 10, 2, 23, 30, 0));
    useWellMindStore.getState().addMoodEntry('happy');
    vi.setSystemTime(new Date(2026, 10, 3, 7, 0, 0));
    useWellMindStore.getState().addMoodEntry('happy');
    vi.setSystemTime(new Date(2026, 10, 4, 20, 0, 0));
    useWellMindStore.getState().addMoodEntry('sad');
    expect(useWellMindStore.getState().currentStreak).toBe(3);
  });

  it('resets after a missed day', () => {
    useWellMindStore.getState().addMoodEntry('happy');
    vi.setSystemTime(new Date(2026, 10, 3, 9, 0, 0));
    useWellMindStore.getState().addMoodEntry('happy');
    vi.setSystemTime(new Date(2026, 10, 5, 9, 0, 0));
    useWellMindStore.getState().addMoodEntry('happy');
    expect(useWellMindStore.getState().currentStreak).toBe(1);
  });
});
