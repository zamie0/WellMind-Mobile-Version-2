export type SmartwatchConnectionState = 'checking' | 'disconnected' | 'connecting' | 'connected' | 'unavailable' | 'error';

export type HealthInsightPeriod = 'day' | 'week' | 'month';

export interface HealthConnectStatus {
  isNative: boolean;
  isAvailable: boolean;
  permissionsGranted: boolean;
  sdkStatus?: number;
  message?: string;
}

export interface HealthSnapshot {
  steps: number;
  sleepScore: number;
  restingHr: number;
  stressLevel: string;
  spo2: number;
  recovery: number;
  sleepHours: number;
  period?: HealthInsightPeriod;
  periodDays?: number;
  /** Calendar date for day snapshots (YYYY-MM-DD). */
  date?: string;
  lastSyncAt?: string;
}

export interface HealthDayRecord {
  date: string;
  steps: number;
  sleepHours: number;
  sleepScore: number;
  heartRate: number;
  spo2: number;
}

export interface HealthHistory {
  days: HealthDayRecord[];
  historyDays: number;
}

export interface HealthSnapshotOptions {
  period?: HealthInsightPeriod;
}

export interface HealthHistoryOptions {
  days?: number;
}

/**
 * Abstraction over the native health data source (Android Health Connect). Brand-independent:
 * any app that writes supported records into Health Connect works. See provider.ts.
 *
 * Note the four separate concerns the UI must not conflate:
 *  - availability   → HealthConnectStatus.isAvailable / sdkStatus (Health Connect installed & supported)
 *  - permission     → HealthConnectStatus.permissionsGranted
 *  - data           → snapshot values (0 = no records in the period, NOT "watch disconnected")
 *  - watch link     → not observable through Health Connect; only inferable from record recency
 */
export interface HealthDataProvider {
  isNative(): boolean;
  getStatus(): Promise<HealthConnectStatus>;
  requestPermissions(): Promise<HealthConnectStatus>;
  getSnapshot(options?: HealthSnapshotOptions): Promise<HealthSnapshot>;
  getHistory(options?: HealthHistoryOptions): Promise<HealthHistory>;
  openHealthConnect(): Promise<{ opened: boolean; message?: string }>;
  installHealthConnect(): Promise<{ opened: boolean; message?: string }>;
}
