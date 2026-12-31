/**
 * RETIRED TOMBSTONE — Dynamic server-custody wallet signing.
 *
 * The previous implementation provisioned/signing server wallets for agent
 * payments. That model let any caller who knew an associated agent address
 * spend a provisioned server wallet, so it is unsafe as a public API and is
 * outside the focused payer-signed x402 product. The implementation has been
 * removed from the active package surface. Do not resurrect it without
 * wallet-bound authentication, operator policy controls, settlement tests,
 * and explicit product approval.
 */

export const DYNAMIC_WALLET_RETIRED_MESSAGE =
  'Dynamic server-custody wallet signing is retired. Use payer-signed exact x402 USDC on Base.';

export function isDynamicConfigured(): boolean {
  return false;
}

export function getDynamicConfigStatus() {
  return {
    configured: false,
    mode: 'retired' as const,
    reason: DYNAMIC_WALLET_RETIRED_MESSAGE,
  };
}

export class DynamicWalletService {
  constructor() {
    throw new Error(DYNAMIC_WALLET_RETIRED_MESSAGE);
  }
}

export function getDynamicWalletService(): never {
  throw new Error(DYNAMIC_WALLET_RETIRED_MESSAGE);
}

export function createDynamicWalletService(): never {
  throw new Error(DYNAMIC_WALLET_RETIRED_MESSAGE);
}

export function resetDynamicWalletService(): void {
  // no-op compatibility shim
}
