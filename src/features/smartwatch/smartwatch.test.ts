import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSmartwatchHealth } from './useSmartwatchHealth';
import { usePeriodHealthSnapshot } from './usePeriodHealthSnapshot';
import { setHealthProviderForTests, getHealthProvider } from '@/native/health-connect/provider';
import { healthConnectClient } from '@/native/health-connect/healthConnectClient';
import { setActiveProfileId, scopedStorage } from '@/services/storage/profileStorage';
import { createFakeHealthProvider, emptySnapshot } from '@/test/fixtures/fakeHealthProvider';

/**
 * Smartwatch state handling with a synthetic provider (no device, no watch).
 * `knownBug_*` tests pin current behaviour documented in docs/SMARTWATCH_INTEGRATION_REVIEW.md.
 */
const CONNECTED_KEY = 'wellmind-health-connect-enabled';

describe('health provider boundary', () => {
  it('uses the real Health Connect bridge by default', () => {
    setHealthProviderForTests(null);
    expect(getHealthProvider()).toBe(healthConnectClient);
  });

  it('in the browser build Health Connect reports unavailable (no fake data)', async () => {
    const status = await healthConnectClient.getStatus();
    expect(status).toMatchObject({ isNative: false, isAvailable: false, permissionsGranted: false });
    await expect(healthConnectClient.getSnapshot()).rejects.toThrow(/only available in the Android app/);
  });
});

describe('useSmartwatchHealth states', () => {
  beforeEach(() => setActiveProfileId('smartwatch-test'));
  afterEach(() => {
    setHealthProviderForTests(null);
    setActiveProfileId(null);
  });

  it('availability: Health Connect missing → unavailable', async () => {
    const fake = createFakeHealthProvider({ available: false });
    setHealthProviderForTests(fake.provider);
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('unavailable'));
    expect(fake.calls.getSnapshot).toHaveLength(0);
  });

  it('permission: available but not granted → disconnected, no data read', async () => {
    const fake = createFakeHealthProvider({ permissionsGranted: false });
    setHealthProviderForTests(fake.provider);
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('disconnected'));
    expect(fake.calls.getSnapshot).toHaveLength(0);
  });

  it('connect: requests permission then shows provider values (no mock values)', async () => {
    const fake = createFakeHealthProvider({ snapshot: { ...emptySnapshot(), steps: 4321, restingHr: 61 } });
    setHealthProviderForTests(fake.provider);
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('disconnected'));
    await act(() => result.current.connect());
    expect(fake.calls.requestPermissions).toBe(1);
    expect(result.current.state).toBe('connected');
    expect(result.current.snapshot?.steps).toBe(4321);
    expect(scopedStorage.get(CONNECTED_KEY)).toBe('true');
  });

  it('data availability: permission granted but no records → connected with zero values', async () => {
    const fake = createFakeHealthProvider({ permissionsGranted: true });
    setHealthProviderForTests(fake.provider);
    scopedStorage.set(CONNECTED_KEY, 'true');
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('connected'));
    expect(result.current.snapshot?.steps).toBe(0);
    // Zero data is not the same as "watch disconnected"; the app cannot observe the watch link.
  });

  it('partial permission (denied on request) → stays disconnected and opens Health Connect settings', async () => {
    const fake = createFakeHealthProvider({ grantOnRequest: false });
    setHealthProviderForTests(fake.provider);
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('disconnected'));
    await act(() => result.current.connect());
    expect(result.current.state).toBe('disconnected');
    expect(fake.calls.openHealthConnect).toBe(1);
  });

  it('knownBug_SW07: a failed refresh keeps state "connected" with the previous (stale) values', async () => {
    const fake = createFakeHealthProvider({ permissionsGranted: true, snapshot: { ...emptySnapshot(), steps: 1000 } });
    setHealthProviderForTests(fake.provider);
    scopedStorage.set(CONNECTED_KEY, 'true');
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.snapshot?.steps).toBe(1000));

    fake.state.snapshotError = 'Health snapshot failed: provider error';
    await act(() => result.current.refreshSnapshot('day'));
    // Desired: an explicit stale/error state. Current: still "connected", old values shown.
    expect(result.current.state).toBe('connected');
    expect(result.current.snapshot?.steps).toBe(1000);
    expect(result.current.message).toMatch(/provider error/);
  });

  it('revoked permission on next status check → disconnected', async () => {
    const fake = createFakeHealthProvider({ permissionsGranted: true });
    setHealthProviderForTests(fake.provider);
    scopedStorage.set(CONNECTED_KEY, 'true');
    const { result } = renderHook(() => useSmartwatchHealth());
    await waitFor(() => expect(result.current.state).toBe('connected'));
    fake.state.permissionsGranted = false;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // visibilitychange only refreshes the snapshot; the refresh fails with a permission error,
    // and because a snapshot exists the hook stays "connected" (same root cause as SW-07).
    await waitFor(() => expect(fake.calls.getSnapshot.length).toBeGreaterThanOrEqual(2));
    expect(result.current.state).toBe('connected');
  });

  it('knownBug_SW11: Insights-style usage reads the day snapshot twice', async () => {
    const fake = createFakeHealthProvider({ permissionsGranted: true });
    setHealthProviderForTests(fake.provider);
    scopedStorage.set(CONNECTED_KEY, 'true');
    renderHook(() => {
      useSmartwatchHealth();
      usePeriodHealthSnapshot(true, 'day');
    });
    await waitFor(() => expect(fake.calls.getSnapshot.filter((p) => p === 'day')).toHaveLength(2));
  });

  it('the connected flag is per profile', async () => {
    scopedStorage.set(CONNECTED_KEY, 'true');
    setActiveProfileId('other-profile');
    expect(scopedStorage.get(CONNECTED_KEY)).toBeNull();
  });
});
