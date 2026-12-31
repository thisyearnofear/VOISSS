/**
 * RETIRED DORMANT MODULE — OWS multi-chain payment compatibility was removed
 * from the focused VOISSS payment surface.
 *
 * This file is intentionally a tombstone rather than a payment implementation.
 * The old module contained development/demo acceptance paths and an x402-only
 * verification path that could expose a verification artifact as if settlement
 * had occurred. Do not resurrect payment acceptance here without an explicit
 * settlement design, payer binding, production tests, and product approval.
 */

export const OWS_SUPPORTED_CHAINS = {} as const;
export type ChainId = never;
export type ChainType = 'evm' | 'solana';

export interface OWSWalletInfo {
  address: string;
  chainId: string;
  chainType: ChainType;
}

export interface OWSPaymentRequirements {
  amount: string;
  currency: 'USDC';
  recipient: string;
  chainId: string;
  x402Requirements?: unknown;
}

export interface OWSPaymentVerification {
  success: boolean;
  error?: string;
  txHash?: string;
  chainId?: string;
  from?: string;
  to?: string;
  amount?: string;
}

const RETIRED_MESSAGE =
  'OWS multi-chain payment compatibility is retired. Use payer-signed x402 exact USDC payment on Base.';

export function extractOWSWallet(): OWSWalletInfo | null {
  return null;
}

export function hasOWSWallet(): boolean {
  return false;
}

export async function createOWSPaymentRequirements(): Promise<never> {
  throw new Error(RETIRED_MESSAGE);
}

export async function verifyOWSPayment(): Promise<OWSPaymentVerification> {
  return { success: false, error: RETIRED_MESSAGE };
}

export function formatOWSPaymentInstructions(): string {
  return RETIRED_MESSAGE;
}

export function createOWSPaymentResponse(): Response {
  return new Response(
    JSON.stringify({ success: false, code: 'OWS_RETIRED', error: RETIRED_MESSAGE }),
    { status: 410, headers: { 'content-type': 'application/json' } }
  );
}
