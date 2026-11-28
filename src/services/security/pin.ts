/**
 * Local PIN hashing and lockout policy.
 *
 * PINs are never stored. A PBKDF2-SHA-256 hash (random 16-byte salt) is stored in the local
 * profile registry. This protects the PIN against casual inspection of app storage, but a
 * 6-digit PIN can still be brute-forced offline by someone who can copy the app's storage, so
 * it is a privacy lock – not encryption of the data itself (see docs/OFFLINE_MODE.md).
 */

export const PIN_LENGTH = 6;
export const PBKDF2_ITERATIONS = 210_000;
export const MAX_FREE_ATTEMPTS = 5;

export interface PinRecord {
  salt: string;
  hash: string;
  iterations: number;
  algorithm: 'PBKDF2-SHA-256';
}

export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

const toBase64 = (bytes: Uint8Array) => {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
};

const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

const getSubtle = (): SubtleCrypto => {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure PIN storage needs a secure context (the Android app or http://localhost).');
  }
  return subtle;
};

export const isPinCryptoAvailable = () => Boolean(globalThis.crypto?.subtle);

const derive = async (pin: string, salt: Uint8Array, iterations: number) => {
  const subtle = getSubtle();
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as unknown as BufferSource, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
};

export const hashPin = async (pin: string, iterations = PBKDF2_ITERATIONS): Promise<PinRecord> => {
  if (!isValidPin(pin)) throw new Error(`PIN must be ${PIN_LENGTH} digits`);
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const hash = await derive(pin, salt, iterations);
  return { salt: toBase64(salt), hash: toBase64(hash), iterations, algorithm: 'PBKDF2-SHA-256' };
};

export const verifyPin = async (pin: string, record: PinRecord): Promise<boolean> => {
  if (!isValidPin(pin)) return false;
  const expected = fromBase64(record.hash);
  const actual = await derive(pin, fromBase64(record.salt), record.iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
};

/**
 * Lockout delay after a failed attempt. The first five failures are free; afterwards the delay
 * doubles from 30 s up to a 15 minute ceiling.
 */
export const lockoutDelayMs = (failedAttempts: number) => {
  if (failedAttempts < MAX_FREE_ATTEMPTS) return 0;
  const step = failedAttempts - MAX_FREE_ATTEMPTS;
  return Math.min(30_000 * 2 ** step, 15 * 60_000);
};
