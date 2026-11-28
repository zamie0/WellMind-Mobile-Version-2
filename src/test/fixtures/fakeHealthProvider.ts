import type {
  HealthConnectStatus,
  HealthDataProvider,
  HealthHistory,
  HealthSnapshot,
  HealthSnapshotOptions,
} from '@/native/health-connect/types';

/**
 * TEST-ONLY synthetic health data provider. Lives under src/test/ (excluded from the app bundle)
 * and can only be installed via setHealthProviderForTests(), which throws outside test mode.
 */
export interface FakeHealthState {
  native: boolean;
  available: boolean;
  permissionsGranted: boolean;
  grantOnRequest: boolean;
  snapshot: HealthSnapshot;
  snapshotError: string | null;
  history: HealthHistory;
}

export const emptySnapshot = (): HealthSnapshot => ({
  steps: 0,
  sleepScore: 0,
  restingHr: 0,
  stressLevel: 'Unknown',
  spo2: 0,
  recovery: 0,
  sleepHours: 0,
  period: 'day',
  periodDays: 1,
});

export const createFakeHealthProvider = (overrides: Partial<FakeHealthState> = {}) => {
  const state: FakeHealthState = {
    native: true,
    available: true,
    permissionsGranted: false,
    grantOnRequest: true,
    snapshot: emptySnapshot(),
    snapshotError: null,
    history: { days: [], historyDays: 14 },
    ...overrides,
  };
  const calls = { getStatus: 0, requestPermissions: 0, getSnapshot: [] as string[], getHistory: 0, openHealthConnect: 0 };

  const status = (): HealthConnectStatus => ({
    isNative: state.native,
    isAvailable: state.available,
    permissionsGranted: state.available && state.permissionsGranted,
    sdkStatus: state.available ? 3 : 1,
    message: state.available ? 'Health Connect is available.' : 'Install or enable Health Connect on this device.',
  });

  const provider: HealthDataProvider = {
    isNative: () => state.native,
    getStatus: async () => {
      calls.getStatus += 1;
      return status();
    },
    requestPermissions: async () => {
      calls.requestPermissions += 1;
      if (state.grantOnRequest) state.permissionsGranted = true;
      return status();
    },
    getSnapshot: async (options: HealthSnapshotOptions = {}) => {
      calls.getSnapshot.push(options.period ?? 'day');
      if (!state.permissionsGranted) throw new Error('Health Connect permissions are required before syncing data.');
      if (state.snapshotError) throw new Error(state.snapshotError);
      return { ...state.snapshot, period: options.period ?? 'day' };
    },
    getHistory: async () => {
      calls.getHistory += 1;
      return state.history;
    },
    openHealthConnect: async () => {
      calls.openHealthConnect += 1;
      return { opened: true };
    },
    installHealthConnect: async () => ({ opened: true }),
  };

  return { provider, state, calls };
};
