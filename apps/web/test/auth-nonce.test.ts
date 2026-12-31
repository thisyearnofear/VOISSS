import { describe, expect, it } from 'vitest';
import { assertAuthMessageBinding, generateNonce, verifyNonce } from '@/lib/auth';

describe('auth nonce sealing', () => {
  it('generates a server-sealed nonce that verifies', () => {
    const nonce = generateNonce();
    expect(nonce).toMatch(/^[0-9a-f]{104}$/);
    expect(typeof verifyNonce(nonce)).toBe('string');
  });

  it('rejects arbitrary caller-chosen nonce strings', () => {
    expect(() => verifyNonce('caller-chosen')).toThrow('Invalid or expired nonce');
  });
});

describe('auth message binding', () => {
  it('accepts a legacy VOISSS message bound to host, nonce, and Base chain', () => {
    const nonce = generateNonce();
    expect(() => assertAuthMessageBinding({
      nonce,
      expectedDomains: ['localhost:4445'],
      message: `VOISSS Sign In\n\nDomain: localhost:4445\nChain ID: 8453\nNonce: ${nonce}`,
    })).not.toThrow();
  });

  it('accepts a standard SIWE first-line domain binding', () => {
    const nonce = generateNonce();
    expect(() => assertAuthMessageBinding({
      nonce,
      expectedDomains: ['voisss.famile.xyz'],
      message: `voisss.famile.xyz wants you to sign in with your Ethereum account:\n0x0000000000000000000000000000000000000000\n\nURI: https://voisss.famile.xyz\nVersion: 1\nChain ID: 8453\nNonce: ${nonce}`,
    })).not.toThrow();
  });

  it('rejects a message for another domain', () => {
    const nonce = generateNonce();
    expect(() => assertAuthMessageBinding({
      nonce,
      expectedDomains: ['voisss.famile.xyz'],
      message: `evil.example wants you to sign in with your Ethereum account:\n0x0000000000000000000000000000000000000000\n\nChain ID: 8453\nNonce: ${nonce}`,
    })).toThrow('Message domain does not match');
  });

  it('rejects a message for the wrong chain', () => {
    const nonce = generateNonce();
    expect(() => assertAuthMessageBinding({
      nonce,
      expectedDomains: ['voisss.famile.xyz'],
      message: `voisss.famile.xyz wants you to sign in with your Ethereum account:\n0x0000000000000000000000000000000000000000\n\nChain ID: 1\nNonce: ${nonce}`,
    })).toThrow('Chain ID');
  });

  it('accepts a canonical first-party domain when the upstream host differs', () => {
    const nonce = generateNonce();
    expect(() => assertAuthMessageBinding({
      nonce,
      expectedDomains: ['voisss-web.snapflip.workers.dev', 'voisss.famile.xyz'],
      message: `voisss.famile.xyz wants you to sign in with your Ethereum account:\n0x0000000000000000000000000000000000000000\n\nChain ID: 8453\nNonce: ${nonce}`,
    })).not.toThrow();
  });
});
