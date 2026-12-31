import { describe, expect, it } from 'vitest';
import { X402AuthorizationLock } from '@/lib/x402-authorization-lock';

describe('X402AuthorizationLock', () => {
  it('normalizes payer and nonce casing when deriving keys', () => {
    const lock = new X402AuthorizationLock();
    expect(lock.keyFor('0xABCDEF', '0xABC')).toBe('0xabcdef:0xabc');
  });

  it('allows only one same-key authorization in flight and releases it', () => {
    const lock = new X402AuthorizationLock();
    const key = lock.keyFor('0xPayer', '0xNonce');

    expect(lock.tryAcquire(key)).toBe(true);
    expect(lock.tryAcquire(key)).toBe(false);
    expect(lock.size()).toBe(1);

    lock.release(key);
    expect(lock.size()).toBe(0);
    expect(lock.tryAcquire(key)).toBe(true);
  });

  it('does not collide across payers for the same nonce', () => {
    const lock = new X402AuthorizationLock();
    expect(lock.tryAcquire(lock.keyFor('0xaaa', '0x123'))).toBe(true);
    expect(lock.tryAcquire(lock.keyFor('0xbbb', '0x123'))).toBe(true);
    expect(lock.size()).toBe(2);
  });
});
