/**
 * RETIRED TOMBSTONE — unused UI hook for the removed Dynamic server-custody
 * wallet compatibility surface. Standard generation payment is payer-signed
 * exact x402 USDC on Base. This hook remains only so stale accidental imports
 * fail explicitly instead of silently calling the retired API.
 */

"use client";

export const DYNAMIC_WALLET_HOOK_RETIRED_MESSAGE =
  'Dynamic server-custody wallet signing is retired. Use payer-signed exact x402 USDC on Base.';

export function useDynamicWallet(): never {
  throw new Error(DYNAMIC_WALLET_HOOK_RETIRED_MESSAGE);
}
