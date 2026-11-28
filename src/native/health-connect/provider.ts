import { healthConnectClient } from './healthConnectClient';
import type { HealthDataProvider } from './types';

/**
 * Single access point for health data used by the smartwatch hooks.
 *
 * Production always uses the Android Health Connect bridge. Tests may install a fake provider with
 * synthetic data, but only when Vite runs in `test` mode: in development and production builds
 * the override throws, so synthetic readings can never reach the app.
 */
let current: HealthDataProvider = healthConnectClient;

export const getHealthProvider = (): HealthDataProvider => current;

export const setHealthProviderForTests = (provider: HealthDataProvider | null) => {
  if (import.meta.env.MODE !== 'test') {
    throw new Error('Health data provider overrides are only allowed in tests.');
  }
  current = provider ?? healthConnectClient;
};
