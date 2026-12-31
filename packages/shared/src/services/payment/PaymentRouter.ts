/**
 * Unified Payment Router
 *
 * Single entry point for all payments in VOISSS.
 * Routes to: prepaid credits, token-gated tiers, or x402 USDC.
 *
 * Core Principles:
 * - Single source of truth for payment logic
 * - USDC as standard unit of account
 * - Clear method priority: credits → tier → x402
 * - Graceful fallbacks
 */

import {
  PaymentRequest,
  PaymentResult,
  PaymentQuote,
  PaymentMethod,
  ServiceType,
  calculateServiceCost,
  formatUSDC,
  AgentCreditAccount,
  PaymentPreference,
} from './types';
import { getX402Client, X402PaymentPayload, X402PaymentRequirements } from './x402Client';
import { TokenTier } from '../../config/tokenAccess';
import { getTokenAccessService } from '../token/TokenAccessService';
import { RedisUsageTracker, InMemoryUsageTracker, getTracker, getFallbackTracker } from './RedisUsageTracker';
import { getAddress } from 'viem';

// ============================================================================
// TIER-SERVICE MAPPING
// ============================================================================

/**
 * Which services are covered by each tier (no additional payment needed)
 */
const TIER_SERVICE_COVERAGE: Record<TokenTier, ServiceType[]> = {
  none: [],
  basic: ['voice_generation', 'voice_transformation', 'transcription'],
  pro: ['voice_generation', 'voice_transformation', 'dubbing', 'transcription', 'storage'],
  premium: [
    'voice_generation',
    'voice_transformation',
    'dubbing',
    'transcription',
    'storage',
    'video_export',
    'white_label_export',
  ],
};

/**
 * Daily usage limits per tier (resets every 24h)
 */
const TIER_DAILY_LIMITS: Record<TokenTier, Record<ServiceType, number>> = {
  none: {
    voice_generation: 0,
    voice_transformation: 0,
    dubbing: 0,
    transcription: 0,
    storage: 0,
    video_export: 0,
    nft_mint: 0,
    white_label_export: 0,
  },
  basic: {
    voice_generation: 10_000,
    voice_transformation: 300,
    dubbing: 0,
    transcription: 600,
    storage: 100_000_000,
    video_export: 0,
    nft_mint: 0,
    white_label_export: 0,
  },
  pro: {
    voice_generation: 100_000,
    voice_transformation: 3_600,
    dubbing: 600,
    transcription: 3_600,
    storage: 1_000_000_000,
    video_export: 0,
    nft_mint: 0,
    white_label_export: 0,
  },
  premium: {
    voice_generation: 1_000_000,
    voice_transformation: 36_000,
    dubbing: 3_600,
    transcription: 36_000,
    storage: 10_000_000_000,
    video_export: 100,
    nft_mint: 100,
    white_label_export: 100,
  },
};

// ============================================================================
// ASYNC USAGE HELPERS
// All usage calls go through async helpers - no silent sync/Redis mismatch
// ============================================================================

async function getUsage(address: string, service: string): Promise<number> {
  const t = getTracker();
  if (t instanceof RedisUsageTracker) {
    try {
      return await t.getUsage(address, service);
    } catch (error) {
      console.warn('[PaymentRouter] Redis usage read failed; using in-memory fallback:', error);
      return getFallbackTracker().getUsage(address, service);
    }
  }
  return (t as InMemoryUsageTracker).getUsage(address, service);
}

async function recordUsage(address: string, service: string, amount: number): Promise<void> {
  const t = getTracker();
  if (t instanceof RedisUsageTracker) {
    try {
      await t.recordUsage(address, service, amount);
      return;
    } catch (error) {
      // Usage accounting is bookkeeping, not the paid-output correctness
      // boundary. Once settlement succeeds this must never throw into the
      // response path; retain best-effort local usage instead.
      console.warn('[PaymentRouter] Redis usage write failed; using in-memory fallback:', error);
    }
  }
  getFallbackTracker().recordUsage(address, service, amount);
}

// ============================================================================
// CREDIT ACCOUNT STORE
//
// ⚠️  DEV-ONLY: This in-memory store is intentionally ephemeral for local
// development. In production, wire `CreditAccountStore` to the on-chain
// AgentRegistry contract (0xBE857DB4B4bD71a8bf8f50f950eecD7dDe68b85c) which
// already manages USDC credit balances durably on Base mainnet.
// The interface below is the contract that the on-chain adapter must satisfy.
// ============================================================================

export interface ICreditAccountStore {
  getAccount(address: string): Promise<AgentCreditAccount | null>;
  createAccount(address: string): Promise<AgentCreditAccount>;
  deductCredits(address: string, amount: bigint): Promise<boolean>;
  addCredits(address: string, amount: bigint): Promise<void>;
}

class InMemoryCreditAccountStore implements ICreditAccountStore {
  private accounts = new Map<string, AgentCreditAccount>();

  async getAccount(address: string): Promise<AgentCreditAccount | null> {
    return this.accounts.get(address.toLowerCase()) ?? null;
  }

  async createAccount(address: string): Promise<AgentCreditAccount> {
    const account: AgentCreditAccount = {
      address,
      usdcBalance: 0n,
      usdcLocked: 0n,
      totalSpent: 0n,
      lastTopUp: null,
      isActive: true,
    };
    this.accounts.set(address.toLowerCase(), account);
    return account;
  }

  async deductCredits(address: string, amount: bigint): Promise<boolean> {
    const account = await this.getAccount(address);
    if (!account || account.usdcBalance < amount) return false;
    account.usdcBalance -= amount;
    account.totalSpent += amount;
    this.accounts.set(address.toLowerCase(), account);
    return true;
  }

  async addCredits(address: string, amount: bigint): Promise<void> {
    const account = await this.getAccount(address);
    if (account) {
      account.usdcBalance += amount;
      account.lastTopUp = new Date();
      this.accounts.set(address.toLowerCase(), account);
    }
  }
}

// Default to in-memory; swap via setActiveCreditStore() at app bootstrap
let activeCreditStore: ICreditAccountStore = new InMemoryCreditAccountStore();

/**
 * Swap in a production-backed credit store (e.g. on-chain AgentRegistry adapter).
 * Call this once at app bootstrap before any payment is processed.
 */
export function setActiveCreditStore(store: ICreditAccountStore): void {
  activeCreditStore = store;
}

// ============================================================================
// EXACT X402 PAYLOAD VALIDATION
// ============================================================================

/**
 * Cheap local invariants checked before paying for provider generation or
 * even calling the facilitator. The facilitator remains the authoritative
 * signature/chain validator; these checks exist so malformed or wrong-price
 * payloads cannot waste paid upstream work if verification behavior changes.
 */
function validateExactX402Payment(
  userAddress: string,
  payment: X402PaymentPayload,
  requirements: X402PaymentRequirements
): string | null {
  if (requirements.scheme !== 'exact') {
    return 'Only x402 exact payments are supported';
  }
  if (payment.from.toLowerCase() !== userAddress.toLowerCase()) {
    return 'x402 payment sender must match the control wallet';
  }
  if (payment.to.toLowerCase() !== requirements.payTo.toLowerCase()) {
    return 'x402 payment recipient does not match the required payTo address';
  }
  if (payment.value !== requirements.maxAmountRequired) {
    return 'x402 payment amount does not exactly match the required amount';
  }
  if (payment.scheme !== undefined && payment.scheme !== requirements.scheme) {
    return 'x402 payment scheme does not match the required exact scheme';
  }
  if (payment.network !== undefined && payment.network !== requirements.network) {
    return 'x402 payment network does not match the required network';
  }
  return null;
}

// ============================================================================
// PAYMENT ROUTER CLASS
// ============================================================================

export interface PaymentRouterConfig {
  preference: PaymentPreference;
  x402PayTo: string;
  /**
   * Prepaid credits are opt-in because the built-in store is process-memory.
   * Production deployments must leave this false until a durable ledger is wired.
   */
  creditsEnabled?: boolean;
  /**
   * Legacy token-tier pricing/access is opt-in. Focused production traffic
   * should leave this disabled so credits/dev mode does not silently re-enable
   * retired token discounts or token-covered free usage.
   */
  tokenTierPricingEnabled?: boolean;
}

export class PaymentRouter {
  private config: PaymentRouterConfig;
  private x402Client = getX402Client();
  private tokenService = getTokenAccessService();

  constructor(config: PaymentRouterConfig) {
    this.config = config;
    
    // Validate x402PayTo address
    if (!config.x402PayTo || config.x402PayTo === '') {
      console.warn('[PaymentRouter] x402PayTo address not configured. x402 payments will fail.');
      console.warn('[PaymentRouter] Set X402_PAY_TO_ADDRESS environment variable.');
    } else {
      try {
        const checksummed = getAddress(config.x402PayTo);
        console.log('[PaymentRouter] Initialized with x402PayTo:', checksummed);
      } catch (e) {
        console.error('[PaymentRouter] Invalid x402PayTo address:', config.x402PayTo);
        throw new Error(`Invalid x402PayTo address: ${config.x402PayTo}`);
      }
    }
  }

  // ========================================================================
  // QUOTE GENERATION
  // ========================================================================

  async getQuote(
    userAddress: string,
    service: ServiceType,
    quantity: number
  ): Promise<PaymentQuote> {
    const { tier, baseCost, discountedCost, discountPercent } = await this.calculatePrice(userAddress, service, quantity);
    const config = await this.getServiceCostConfig(service);

    const availableMethods: PaymentMethod[] = [];

    const creditsEnabled = this.config.creditsEnabled === true;
    const credits = creditsEnabled ? await this.getAvailableCredits(userAddress) : 0n;
    const alternativeRailsEnabled = this.config.preference !== 'x402_only';
    if (alternativeRailsEnabled && creditsEnabled && credits >= discountedCost) {
      availableMethods.push('credits');
    }

    const tierPricingEnabled = this.config.tokenTierPricingEnabled === true;
    const tierCovers = tierPricingEnabled && await this.tierCoversService(tier, service, userAddress, quantity);
    if (alternativeRailsEnabled && tierPricingEnabled && (tierCovers || discountedCost === 0n)) {
      availableMethods.push('tier');
    }

    availableMethods.push('x402');

    const recommendedMethod = this.selectBestMethod(
      availableMethods,
      this.config.preference,
      credits,
      discountedCost,
      userAddress
    );

    return {
      service,
      quantity,
      baseCost,
      estimatedCost: discountedCost,
      unitCost: config.unitCost ?? 0n,
      discountPercent,
      availableMethods,
      recommendedMethod,
      creditsAvailable: credits,
      currentTier: tier,
      tierCoversService: tierCovers || discountedCost === 0n,
    };
  }

  // ========================================================================
  // PAYMENT PROCESSING
  // ========================================================================

  async process(request: PaymentRequest): Promise<PaymentResult> {
    const { userAddress, service, quantity } = request;
    const quote = await this.getQuote(userAddress, service, quantity);
    const cost = quote.estimatedCost;

    switch (quote.recommendedMethod) {
      case 'credits':
        return this.processCreditPayment(userAddress, quote.baseCost, cost, quote.discountPercent);
      case 'tier':
        return this.processTierAccess(userAddress, service, quantity, quote.baseCost);
      case 'x402':
        return {
          success: false,
          method: 'none',
          baseCost: quote.baseCost,
          cost,
          discountApplied: quote.discountPercent / 100,
          error: 'x402 payment requires client-side signing',
          fallbackAvailable: true,
        };
      default:
        return {
          success: false,
          method: 'none',
          baseCost: quote.baseCost,
          cost,
          error: 'No payment method available',
        };
    }
  }

  /**
   * Verify an x402 authorization without settling it. Resource generation uses
   * this before doing paid work, then calls settleX402Payment immediately
   * before exposing the output.
   */
  async verifyX402Payment(
    userAddress: string,
    service: ServiceType,
    quantity: number,
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<PaymentResult> {
    const { baseCost, discountedCost, discountPercent } = await this.calculatePrice(userAddress, service, quantity);

    const localValidationError = validateExactX402Payment(userAddress, payment, requirements);
    if (localValidationError) {
      return {
        success: false,
        method: 'x402',
        baseCost,
        cost: discountedCost,
        discountApplied: discountPercent / 100,
        error: localValidationError,
      };
    }

    const verification = await this.x402Client.verifyPayment(payment, requirements);

    if (!verification.success) {
      console.error('[PaymentRouter] x402 payment verification failed:', verification.error);
      return {
        success: false,
        method: 'x402',
        baseCost,
        cost: discountedCost,
        discountApplied: discountPercent / 100,
        error: verification.error || 'Payment verification failed',
      };
    }

    return {
      success: true,
      method: 'x402',
      baseCost,
      cost: discountedCost,
      discountApplied: discountPercent / 100,
    };
  }

  /**
   * Settle a previously verified x402 payment. This is the point at which USDC
   * is actually transferred and the authorization nonce is consumed.
   */
  async settleX402Payment(
    userAddress: string,
    service: ServiceType,
    quantity: number,
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<PaymentResult> {
    const { baseCost, discountedCost, discountPercent } = await this.calculatePrice(userAddress, service, quantity);
    const settlement = await this.x402Client.settlePayment(payment, requirements);

    if (!settlement.success) {
      console.error('[PaymentRouter] x402 payment settlement failed:', settlement.error);
      return {
        success: false,
        method: 'x402',
        baseCost,
        cost: discountedCost,
        discountApplied: discountPercent / 100,
        error: settlement.error || 'Payment settlement failed',
      };
    }

    await recordUsage(userAddress, service, quantity);

    return {
      success: true,
      method: 'x402',
      txHash: settlement.txHash,
      baseCost,
      cost: discountedCost,
      discountApplied: discountPercent / 100,
    };
  }

  /**
   * Compatibility helper for callers that do not perform work between verify
   * and settle. vocalize uses the split methods above so failed generation is
   * not charged merely because an authorization verified.
   */
  async processX402Payment(
    userAddress: string,
    service: ServiceType,
    quantity: number,
    payment: X402PaymentPayload,
    requirements: X402PaymentRequirements
  ): Promise<PaymentResult> {
    const verification = await this.verifyX402Payment(userAddress, service, quantity, payment, requirements);
    if (!verification.success) return verification;
    return this.settleX402Payment(userAddress, service, quantity, payment, requirements);
  }

  // ========================================================================
  // PRIVATE METHODS
  // ========================================================================

  /**
   * Canonical metered price. x402-only traffic uses the public per-character
   * rate with no token-tier or hidden-address discount. Legacy tier pricing is
   * evaluated only for explicitly enabled compatibility rails.
   */
  private async calculatePrice(
    userAddress: string,
    service: ServiceType,
    quantity: number
  ): Promise<{ tier: TokenTier; baseCost: bigint; discountedCost: bigint; discountPercent: number }> {
    if (this.config.preference === 'x402_only' || this.config.tokenTierPricingEnabled !== true) {
      const flat = calculateServiceCost(service, quantity, 'none');
      return { tier: 'none', ...flat };
    }

    const tier = await this.getUserTier(userAddress);
    return {
      tier,
      ...calculateServiceCost(service, quantity, tier, userAddress),
    };
  }

  private async getAvailableCredits(address: string): Promise<bigint> {
    const account = await activeCreditStore.getAccount(address);
    return account?.usdcBalance ?? 0n;
  }

  private async getUserTier(address: string): Promise<TokenTier> {
    try {
      const balances = await this.tokenService.getTokenBalances(address);
      return balances.tier;
    } catch {
      return 'none';
    }
  }

  private async getServiceCostConfig(service: ServiceType) {
    const { SERVICE_COSTS } = await import('./types');
    return SERVICE_COSTS[service];
  }

  private async tierCoversService(
    tier: TokenTier,
    service: ServiceType,
    address: string,
    quantity: number
  ): Promise<boolean> {
    const coveredServices = TIER_SERVICE_COVERAGE[tier];
    if (!coveredServices.includes(service)) return false;

    const currentUsage = await getUsage(address, service);
    const limit = TIER_DAILY_LIMITS[tier][service];
    return currentUsage + quantity <= limit;
  }

  private selectBestMethod(
    available: PaymentMethod[],
    preference: PaymentPreference,
    _creditsAvailable: bigint,
    cost: bigint,
    _address?: string
  ): PaymentMethod {
    if (cost === 0n && available.includes('tier')) return 'tier';

    switch (preference) {
      case 'credits_first':
        if (available.includes('credits')) return 'credits';
        if (available.includes('tier')) return 'tier';
        return 'x402';
      case 'tier_if_available':
        if (available.includes('tier')) return 'tier';
        if (available.includes('credits')) return 'credits';
        return 'x402';
      case 'x402_only':
        return 'x402';
      default:
        if (available.includes('credits')) return 'credits';
        if (available.includes('tier')) return 'tier';
        return 'x402';
    }
  }

  private async processCreditPayment(
    address: string,
    baseCost: bigint,
    discountedCost: bigint,
    discountPercent: number
  ): Promise<PaymentResult> {
    if (this.config.creditsEnabled !== true) {
      return {
        success: false,
        method: 'credits',
        baseCost,
        cost: discountedCost,
        discountApplied: discountPercent / 100,
        error: 'Prepaid credits are disabled until backed by a durable ledger',
        fallbackAvailable: true,
      };
    }

    const success = await activeCreditStore.deductCredits(address, discountedCost);

    if (!success) {
      const available = await this.getAvailableCredits(address);
      return {
        success: false,
        method: 'credits',
        baseCost,
        cost: discountedCost,
        discountApplied: discountPercent / 100,
        error: `Insufficient credits. Required: ${formatUSDC(discountedCost)}, Available: ${formatUSDC(available)}`,
        fallbackAvailable: true,
      };
    }

    const remaining = await this.getAvailableCredits(address);
    return {
      success: true,
      method: 'credits',
      baseCost,
      cost: discountedCost,
      discountApplied: discountPercent / 100,
      remainingCredits: remaining,
    };
  }

  private async processTierAccess(
    address: string,
    service: ServiceType,
    quantity: number,
    baseCost: bigint
  ): Promise<PaymentResult> {
    const tier = await this.getUserTier(address);
    await recordUsage(address, service, quantity);
    return {
      success: true,
      method: 'tier',
      tier,
      baseCost,
      cost: 0n,
      discountApplied: 1.0,
    };
  }

  // ========================================================================
  // ADMIN METHODS
  // ========================================================================

  async depositCredits(address: string, amount: bigint): Promise<void> {
    if (this.config.creditsEnabled !== true) {
      throw new Error('Prepaid credits are disabled until backed by a durable ledger');
    }
    let account = await activeCreditStore.getAccount(address);
    if (!account) account = await activeCreditStore.createAccount(address);
    await activeCreditStore.addCredits(address, amount);
  }

  async getCreditBalance(address: string): Promise<bigint> {
    return this.getAvailableCredits(address);
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let paymentRouter: PaymentRouter | null = null;

export function getPaymentRouter(config?: PaymentRouterConfig): PaymentRouter {
  if (!paymentRouter) {
    paymentRouter = new PaymentRouter(config ?? {
      preference: 'x402_only',
      x402PayTo: process.env.X402_PAY_TO_ADDRESS ?? '',
      creditsEnabled: false,
    });
  }
  return paymentRouter;
}

export function createPaymentRouter(config: PaymentRouterConfig): PaymentRouter {
  return new PaymentRouter(config);
}

export function resetPaymentRouter(): void {
  paymentRouter = null;
}
