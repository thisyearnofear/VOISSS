/**
 * x402 Client Wrapper
 * 
 * Uses the Coinbase CDP Facilitator for payment verification and settlement.
 * USDC-only, Base-only - following x402 best practices.
 * 
 * Core Principles:
 * - CDP Facilitator (official Coinbase, v1+v2, free tier 1k tx/month)
 * - USDC only (protocol standard)
 * - Gasless transfers via EIP-3009
 * - Facilitator handles settlement
 */

import { getAddress } from 'viem';
import { generateJwt } from '@coinbase/cdp-sdk/auth';

// ============================================================================
// X402 PROTOCOL CONSTANTS
// ============================================================================

export const X402_CONSTANTS = {
  // Facilitator URLs
  CDP_FACILITATOR_URL: 'https://api.cdp.coinbase.com/platform/v2/x402',
  FACILITATOR_URL_TESTNET: 'https://x402.org/facilitator',

  // Networks
  NETWORK_BASE: 'base',
  NETWORK_BASE_SEPOLIA: 'base-sepolia',

  // USDC Contract Addresses
  USDC_BASE: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  USDC_BASE_SEPOLIA: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',

  // EIP-712 Domain for USDC
  EIP712_NAME: 'USD Coin',
  EIP712_VERSION: '2',

  // Headers
  PAYMENT_REQUIRED_HEADER: 'X-PAYMENT-REQUIRED',
  PAYMENT_HEADER: 'X-PAYMENT',
  PAYMENT_RESPONSE_HEADER: 'X-PAYMENT-RESPONSE',

  // Status
  STATUS_PAYMENT_REQUIRED: 402,
} as const;

// ============================================================================
// TYPES
// ============================================================================

export interface X402Config {
  facilitatorUrl: string;
  network: 'base' | 'base-sepolia';
  maxTimeoutSeconds: number;
  cdpApiKeyId?: string;
  cdpApiKeySecret?: string;
}

export interface X402PaymentRequirements {
  scheme: 'exact' | 'upto';
  network: string;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: {
    name: string;
    version: string;
  };
}

export interface X402PaymentPayload {
  signature: string;
  from: string;
  to: string;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: string;
  /** Present for canonical x402 wire payloads; absent only in the legacy VOISSS flat compatibility shape. */
  scheme?: string;
  network?: string;
  x402Version?: number;
}

/** Canonical x402 wire payload emitted by standard x402 clients. */
export interface X402WirePaymentPayload {
  x402Version: number;
  scheme: string;
  network: string;
  payload: {
    signature: string;
    authorization: {
      from: string;
      to: string;
      value: string;
      validAfter: string | number;
      validBefore: string | number;
      nonce: string;
    };
  };
}

// ============================================================================
// DEFAULT CONFIGURATION
// ============================================================================

export const DEFAULT_CONFIG: X402Config = {
  facilitatorUrl: process.env.CDP_FACILITATOR_URL || X402_CONSTANTS.CDP_FACILITATOR_URL,
  network: 'base',
  maxTimeoutSeconds: 60,
  cdpApiKeyId: process.env.CDP_API_KEY_ID,
  cdpApiKeySecret: process.env.CDP_API_KEY_SECRET,
};

// ============================================================================
// X402 CLIENT CLASS
// ============================================================================

export class X402Client {
  private config: X402Config;

  constructor(config: Partial<X402Config> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  get usdcAddress(): string {
    return this.config.network === 'base'
      ? X402_CONSTANTS.USDC_BASE
      : X402_CONSTANTS.USDC_BASE_SEPOLIA;
  }

  get networkId(): string {
    return this.config.network === 'base'
      ? X402_CONSTANTS.NETWORK_BASE
      : X402_CONSTANTS.NETWORK_BASE_SEPOLIA;
  }

  private isCdpFacilitator(): boolean {
    return this.config.facilitatorUrl.includes('api.cdp.coinbase.com');
  }

  private async getCdpAuthHeaders(method: string, path: string): Promise<Record<string, string>> {
    if (!this.isCdpFacilitator()) return {};
    
    if (!this.config.cdpApiKeyId || !this.config.cdpApiKeySecret) {
      console.error('[x402] CDP API keys not configured. Set CDP_API_KEY_ID and CDP_API_KEY_SECRET environment variables.');
      throw new Error('CDP API keys required for x402 payment verification');
    }

    try {
      const jwt = await generateJwt({
        apiKeyId: this.config.cdpApiKeyId,
        apiKeySecret: this.config.cdpApiKeySecret,
        requestMethod: method,
        requestHost: 'api.cdp.coinbase.com',
        requestPath: path,
      });

      return { 'Authorization': `Bearer ${jwt}` };
    } catch (error) {
      console.error('[x402] Failed to generate CDP JWT:', error);
      throw new Error('Failed to authenticate with CDP facilitator');
    }
  }

  /**
   * Create payment requirements for x402 protocol
   * 
   * @param resourceUrl - The API endpoint being paid for
   * @param amount - Payment amount in atomic USDC units (bigint) or as string ("$0.01" or "1000000")
   * @param payTo - REQUIRED: Recipient wallet address (must be provided by caller)
   * @param description - Optional description of the payment
   * @throws Error if payTo is not provided or is invalid
   */
  createRequirements(
    resourceUrl: string,
    amount: string | bigint,
    payTo: string,
    description: string = ''
  ): X402PaymentRequirements {
    let amountAtomicUnits: string;

    if (typeof amount === 'bigint') {
      amountAtomicUnits = amount.toString();
    } else if (typeof amount === 'string') {
      // If it's a pure numeric string (no $ and no .), assume it's already atomic USDC units
      if (/^\d+$/.test(amount)) {
        amountAtomicUnits = amount;
      } else {
        // Handle currency strings like "$0.01" or "0.01"
        const match = amount.match(/\$?([\d.]+)/);
        if (!match) {
          throw new Error(`Invalid amount format: ${amount}`);
        }
        
        // Use integer arithmetic rather than floating-point multiplication.
        const parts = match[1].split('.');
        const whole = parts[0] || '0';
        const fraction = (parts[1] || '').padEnd(6, '0').slice(0, 6);
        amountAtomicUnits = (BigInt(whole) * 1_000_000n + BigInt(fraction)).toString();
      }
    } else {
      throw new Error(`Unsupported amount type: ${typeof amount}`);
    }

    // Validate payTo is provided - no more silent fallbacks
    if (!payTo || payTo.trim() === '') {
      throw new Error(
        'x402 payTo address is REQUIRED. Provide the recipient wallet address explicitly. ' +
        'Do not rely on hardcoded fallbacks - always specify who should receive payment.'
      );
    }

    let checksummedPayTo: string;
    try {
      checksummedPayTo = getAddress(payTo.trim());
    } catch (e) {
      throw new Error(
        `Invalid x402 payTo address format: "${payTo}". Must be a valid Ethereum address (0x...40 hex chars).`
      );
    }

    return {
      scheme: 'exact',
      network: this.networkId,
      maxAmountRequired: amountAtomicUnits,
      resource: resourceUrl,
      description,
      mimeType: 'application/json',
      payTo: checksummedPayTo,
      maxTimeoutSeconds: this.config.maxTimeoutSeconds,
      asset: this.usdcAddress,
      extra: {
        name: X402_CONSTANTS.EIP712_NAME,
        version: X402_CONSTANTS.EIP712_VERSION,
      },
    };
  }

  async verifyPayment(
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<{ success: boolean; error?: string }> {
    const { signature, from, to, value, validAfter, validBefore, nonce } = payment;

    try {
      const authHeaders = await this.getCdpAuthHeaders('POST', '/platform/v2/x402/verify');

      const requestBody = {
        x402Version: 1,
        paymentPayload: {
          x402Version: 1,
          scheme: requirements.scheme,
          network: requirements.network,
          payload: {
            signature,
            authorization: { from, to, value, validAfter, validBefore, nonce },
          },
        },
        paymentRequirements: requirements,
      };

      console.log('[x402] Verifying payment with CDP facilitator:', {
        from,
        to,
        value,
        facilitatorUrl: this.config.facilitatorUrl,
      });

      const response = await fetch(`${this.config.facilitatorUrl}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[x402] CDP facilitator error:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText,
        });
        return { success: false, error: `Facilitator error (${response.status}): ${errorText}` };
      }

      const result = await response.json();
      
      const isValid = result.isValid === true || result.success === true;
      console.log('[x402] CDP verification result:', { success: isValid });

      // Verification is not settlement. Even if a facilitator implementation
      // echoes a transaction-like field here, never expose it as a txHash from
      // verify: only a successful /settle response may produce payment proof.
      return {
        success: isValid,
        error: isValid ? undefined : result.error || result.invalidReason || result.invalidMessage || 'Payment verification failed',
      };
    } catch (error) {
      console.error('[x402] Payment verification exception:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Verification failed',
      };
    }
  }

  /**
   * Settle a previously verified payment through the configured facilitator.
   *
   * Verification alone only proves that an EIP-3009 authorization is well formed;
   * it does not transfer USDC or consume the nonce. Resource servers must settle
   * before exposing paid output. Both v1 (`txHash`) and v2 (`transaction`)
   * facilitator response shapes are normalized here.
   */
  async settlePayment(
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<{ success: boolean; txHash?: string; error?: string; payer?: string; network?: string }> {
    const { signature, from, to, value, validAfter, validBefore, nonce } = payment;

    try {
      const authHeaders = await this.getCdpAuthHeaders('POST', '/platform/v2/x402/settle');
      const requestBody = {
        x402Version: 1,
        paymentPayload: {
          x402Version: 1,
          scheme: requirements.scheme,
          network: requirements.network,
          payload: {
            signature,
            authorization: { from, to, value, validAfter, validBefore, nonce },
          },
        },
        paymentRequirements: requirements,
      };

      const response = await fetch(`${this.config.facilitatorUrl}/settle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[x402] Facilitator settlement error:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText,
        });
        return { success: false, error: `Settlement error (${response.status}): ${errorText}` };
      }

      const result = await response.json();
      const txHash = result.transaction || result.txHash || result.transactionHash;
      const success = result.success === true && typeof txHash === 'string' && txHash.length > 0;
      console.log('[x402] Facilitator settlement result:', {
        success,
        transaction: txHash,
        payer: result.payer,
        network: result.network,
      });

      return {
        success,
        txHash: success ? txHash : undefined,
        payer: result.payer,
        network: result.network,
        error: success
          ? undefined
          : result.errorMessage || result.errorReason || result.error || 'Payment settlement failed or returned no transaction hash',
      };
    } catch (error) {
      console.error('[x402] Payment settlement exception:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Settlement failed',
      };
    }
  }

  async validatePayment(
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<{ valid: boolean; error?: string }> {
    try {
      const { signature, from, to, value, validAfter, validBefore, nonce } = payment;
      const authHeaders = await this.getCdpAuthHeaders('POST', '/platform/v2/x402/verify');

      const response = await fetch(`${this.config.facilitatorUrl}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          x402Version: 1,
          paymentPayload: {
            x402Version: 1,
            scheme: requirements.scheme,
            network: requirements.network,
            payload: {
              signature,
              authorization: { from, to, value, validAfter, validBefore, nonce },
            },
          },
          paymentRequirements: requirements,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        return { valid: false, error };
      }

      const result = await response.json();
      return { valid: result.isValid === true || result.valid === true };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Validation failed',
      };
    }
  }

  createTypedData(
    from: string,
    to: string,
    value: string,
    validAfter: number,
    validBefore: number,
    nonce: string
  ): any {
    const chainId = this.config.network === 'base' ? 8453 : 84532;

    return {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        TransferWithAuthorization: [
          { name: 'from', type: 'address' },
          { name: 'to', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
          { name: 'nonce', type: 'bytes32' },
        ],
      },
      domain: {
        name: X402_CONSTANTS.EIP712_NAME,
        version: X402_CONSTANTS.EIP712_VERSION,
        chainId,
        verifyingContract: this.usdcAddress,
      },
      primaryType: 'TransferWithAuthorization',
      message: {
        from,
        to,
        value,
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
        nonce,
      },
    };
  }

  generateNonce(): string {
    const bytes = new Uint8Array(32);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 32; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return '0x' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }
}

// ============================================================================
// SERVER-SIDE MIDDLEWARE HELPERS
// ============================================================================

export function createPaymentRequiredResponse(
  requirements: X402PaymentRequirements
): Response {
  // x402 v1 clients look for the standard `accepts` array. Keep the legacy
  // top-level `requirements` mirror as a compatibility convenience for older
  // VOISSS integrations; new clients should consume `accepts[0]`.
  return new Response(
    JSON.stringify({
      x402Version: 1,
      error: 'Payment required',
      accepts: [requirements],
      requirements,
    }),
    {
      status: 402,
      headers: {
        'Content-Type': 'application/json',
        [X402_CONSTANTS.PAYMENT_REQUIRED_HEADER]: JSON.stringify(requirements),
      },
    }
  );
}

function normalizePaymentPayload(input: unknown): X402PaymentPayload | null {
  if (!input || typeof input !== 'object') return null;

  // Legacy VOISSS shape: flat authorization fields.
  const legacy = input as Partial<X402PaymentPayload>;
  if (
    typeof legacy.signature === 'string' &&
    typeof legacy.from === 'string' &&
    typeof legacy.to === 'string' &&
    legacy.value != null &&
    legacy.validAfter != null &&
    legacy.validBefore != null &&
    typeof legacy.nonce === 'string'
  ) {
    return {
      signature: legacy.signature,
      from: legacy.from,
      to: legacy.to,
      value: String(legacy.value),
      validAfter: String(legacy.validAfter),
      validBefore: String(legacy.validBefore),
      nonce: legacy.nonce,
    };
  }

  // Standard x402 shape: payload.signature + payload.authorization.
  const wire = input as Partial<X402WirePaymentPayload>;
  const authorization = wire.payload?.authorization;
  if (
    typeof wire.payload?.signature === 'string' &&
    authorization &&
    typeof authorization.from === 'string' &&
    typeof authorization.to === 'string' &&
    authorization.value != null &&
    authorization.validAfter != null &&
    authorization.validBefore != null &&
    typeof authorization.nonce === 'string'
  ) {
    return {
      signature: wire.payload.signature,
      from: authorization.from,
      to: authorization.to,
      value: String(authorization.value),
      validAfter: String(authorization.validAfter),
      validBefore: String(authorization.validBefore),
      nonce: authorization.nonce,
      ...(typeof wire.scheme === 'string' && { scheme: wire.scheme }),
      ...(typeof wire.network === 'string' && { network: wire.network }),
      ...(typeof wire.x402Version === 'number' && { x402Version: wire.x402Version }),
    };
  }

  return null;
}

export function parsePaymentHeader(header: string | null): X402PaymentPayload | null {
  if (!header) return null;
  try {
    return normalizePaymentPayload(JSON.parse(header));
  } catch {
    try {
      return normalizePaymentPayload(JSON.parse(Buffer.from(header, 'base64').toString('utf-8')));
    } catch {
      return null;
    }
  }
}

export function createPaymentSuccessResponse(
  data: any,
  txHash: string
): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      [X402_CONSTANTS.PAYMENT_RESPONSE_HEADER]: JSON.stringify({ txHash }),
    },
  });
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let x402Client: X402Client | null = null;

export function getX402Client(config?: Partial<X402Config>): X402Client {
  if (!x402Client) {
    x402Client = new X402Client(config);
  }
  return x402Client;
}

export function createX402Client(config?: Partial<X402Config>): X402Client {
  return new X402Client(config);
}

export function resetX402Client(): void {
  x402Client = null;
}
