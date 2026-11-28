import { describe, expect, it } from 'vitest';
import { hashPin, isValidPin, lockoutDelayMs, verifyPin } from './pin';

describe('local PIN hashing', () => {
  it('accepts only 6-digit PINs', () => {
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12345a')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
  });

  it('never stores the PIN and verifies correctly', async () => {
    const record = await hashPin('482915', 1000);
    expect(JSON.stringify(record)).not.toContain('482915');
    expect(record.salt).not.toEqual('');
    expect(await verifyPin('482915', record)).toBe(true);
    expect(await verifyPin('482916', record)).toBe(false);
  });

  it('uses a random salt per hash', async () => {
    const a = await hashPin('111111', 1000);
    const b = await hashPin('111111', 1000);
    expect(a.salt).not.toEqual(b.salt);
    expect(a.hash).not.toEqual(b.hash);
  });

  it('applies an escalating lockout after five failures', () => {
    expect(lockoutDelayMs(4)).toBe(0);
    expect(lockoutDelayMs(5)).toBe(30_000);
    expect(lockoutDelayMs(6)).toBe(60_000);
    expect(lockoutDelayMs(50)).toBe(15 * 60_000);
  });
});
