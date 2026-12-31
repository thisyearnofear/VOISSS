import { NextRequest, NextResponse } from "next/server";
import {
  VoiceGenerationRequestSchema,
  calculateServiceCost,
  formatUSDC,
  createPaymentRequiredResponse,
  X402PaymentPayload,
  parsePaymentHeader,
  AUDIO_CONFIG,
  SERVICE_COSTS,
  sha256Hex,
  type VoiceLicenseManifest,
  type VoiceLicenseReceipt,
} from "@voisss/shared";
import { getIdentifier } from "@/lib/rate-limit";
import { getAgentRateLimiter } from "@voisss/shared/services/agent-rate-limiter";
import { createHash } from "crypto";
import {
  applyAudioTags,
  resolveModel,
  settingsForModel,
  styleForArchetype,
  synthesizeVoice,
  FALLBACK_MODEL,
  type GenerationOptions,
} from "@/lib/voice-style";
import {
  buildVoiceLicenseManifestBundle,
  createVoiceLicenseReceipt,
  finalizeVoiceLicenseReceiptStorage,
  resolveVoiceLicenseContext,
} from "@/lib/voice-license";
import { listLicenseReceipts, saveLicenseReceipt } from "@/lib/license-store";
import { createVocalizePaymentRouter, devCreditsEnabled } from "@/lib/payment-router";
import { vocalizeX402AuthorizationLock } from "@/lib/x402-authorization-lock";

// Idempotency cache with TTL cleanup
class IdempotencyCache {
  private cache = new Map<string, { result: any; expiresAt: number }>();
  private lastCleanup = Date.now();
  private readonly CLEANUP_INTERVAL = 60 * 60 * 1000; // 1 hour

  get(key: string): { result: any; expiresAt: number } | undefined {
    this.maybeCleanup();
    return this.cache.get(key);
  }

  set(key: string, value: { result: any; expiresAt: number }): void {
    this.cache.set(key, value);
  }

  private maybeCleanup(): void {
    const now = Date.now();
    if (now - this.lastCleanup < this.CLEANUP_INTERVAL) return;
    
    for (const [key, entry] of this.cache) {
      if (entry.expiresAt < now) {
        this.cache.delete(key);
      }
    }
    this.lastCleanup = now;
  }
}

const idempotencyCache = new IdempotencyCache();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Response types
interface VocalizeResponse {
  success: boolean;
  data?: {
    audioUrl: string;
    contentHash: string;
    cost: string; // formatted USDC, e.g. "$0.01"
    costAtomicUsdc?: string;
    baseCost?: string;
    baseCostAtomicUsdc?: string;
    characterCount: number;
    creditBalance?: string; // formatted USDC when dev credits are enabled
    creditBalanceAtomicUsdc?: string;
    tier?: string;
    paymentMethod?: string;
    ipfsHash?: string;
    recordingId?: string;
    txHash?: string;
    license?: {
      manifestHash: string;
      manifestUri: string;
      manifest: VoiceLicenseManifest;
      receipt: VoiceLicenseReceipt;
    };
    licenseError?: string;
    reusedPaymentNonce?: boolean;
  };
  error?: string;
  paymentRequired?: {
    amount: string;
    currency: string;
    reason: string;
  };
}

const CHARS_PER_SECOND = 2.5; // ~150 chars per minute for ElevenLabs multilingual v2

export const runtime = "nodejs";

// Initialize payment router
const paymentRouter = createVocalizePaymentRouter();

/**
 * POST /api/agents/vocalize
 * 
 * Generate voice from text. Standard traffic is payer-signed exact x402 USDC
 * on Base. Process-memory prepaid credits are a local-development escape
 * hatch only; Dynamic server-custody payment signing and OWS multi-chain
 * payment compatibility are retired.
 */
export async function POST(req: NextRequest): Promise<Response> {
  let x402AuthorizationLockKey: string | null = null;

  try {
    // Parse and validate request first (for rate limit identifier)
    const body = await req.json();
    const validatedRequest = VoiceGenerationRequestSchema.parse(body);

    const { text, voiceId, agentAddress, options, archetype, maxDurationMs: requestMaxDurationMs, preview } = validatedRequest;

    // Idempotency keys are scoped to the declared control wallet (or request
    // identifier for previews). An unscoped key must never let one caller replay
    // another payer's generated output or collide across independent agents.
    const idempotencyKey = req.headers.get('Idempotency-Key');
    const x402PaymentHeader = req.headers.get('X-PAYMENT');
    const idempotencySubject = (agentAddress || getIdentifier(req) || 'anonymous').toLowerCase();
    const paymentFingerprint = x402PaymentHeader
      ? createHash('sha256').update(x402PaymentHeader).digest('hex').slice(0, 24)
      : 'unpaid';
    const scopedIdempotencyKey = idempotencyKey
      ? `${idempotencySubject}:${idempotencyKey}:${paymentFingerprint}`
      : null;
    if (scopedIdempotencyKey) {
      const cached = idempotencyCache.get(scopedIdempotencyKey);
      if (cached && cached.expiresAt > Date.now()) {
        return NextResponse.json(cached.result, {
          headers: { 'X-Idempotency-Replay': 'true' },
        });
      }
    }

    // Generation is intentionally limited to resolved provider-catalog voices.
    // Arbitrary ElevenLabs IDs — especially shared-account clones — must not
    // become usable merely because the platform API key can access them.
    // Contributor-owned generation requires an explicit future rights/backend
    // voice binding; marketplace license purchase alone does not grant it here.
    const generationLicenseContext = await resolveVoiceLicenseContext(voiceId, req.nextUrl.origin);
    if (generationLicenseContext.source !== 'platform_catalog') {
      return NextResponse.json({
        success: false,
        error: 'Voice is not available for generation through VOISSS',
        rightsStatus: generationLicenseContext.source === 'provider_unverified' ? 'unverified' : 'generation_not_enabled',
      }, { status: 403 });
    }

    // Marketplace callers pass the catalog id (`platform_<id>`), but the
    // provider API only understands the raw provider voice id.
    const generationVoiceId = generationLicenseContext.providerVoiceId || voiceId;

    if (preview !== true && !agentAddress) {
      return NextResponse.json({
        success: false,
        error: "agentAddress is required for paid generation requests"
      }, { status: 400 });
    }
    // Generation style: caller-specified model/settings win; archetype drives
    // stability/style/speed; free tiers route to flash, paid to v3.
    const generationOptions: GenerationOptions = {
      model: options?.model,
      archetype,
      stability: options?.stability,
      similarity_boost: options?.similarity_boost,
      audioTags: options?.audioTags,
    };
    // Rate limiting and payment verification — not proof that a caller is an
    // AI agent — are the trust boundaries for generation. Browser clients are
    // legitimate preview users, so user-agent/content heuristics are not used
    // as pseudo-identity or security signals.
    // Browser previews are free, but they must not let callers choose a fresh
    // or shared pseudo-address to reset/abuse rate-limit state. Use the
    // verified/payment address for paid traffic and the request identifier
    // (normally IP) for previews.
    const effectiveAgentAddress = preview === true
      ? ""
      : agentAddress || "";
    // NextRequest.ip was removed in Next 15 — derive from proxy headers.
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      '127.0.0.1';
    // Pre-verification abuse identity is always request/IP based. A caller
    // must not be able to mint a fresh rate-limit bucket merely by choosing a
    // new unproven agentAddress. Once x402 verification succeeds, the payment
    // sender is separately bound to receipts and exact-payment checks.
    const agentId = getIdentifier(req) || ip || "anonymous-agent";
    const agentTier: keyof import('@voisss/shared/services/agent-rate-limiter').AgentTierLimits =
      effectiveAgentAddress ? 'registered' : 'unregistered';

    // Cost- and character-aware rate limiting
    const rateLimiter = getAgentRateLimiter();
    const characterCount = text.length;
    // For rate limiting, we use the base cost (before discounts) to prevent abuse of cheaper rates
    const { baseCost: rateLimitCost } = calculateServiceCost('voice_generation', characterCount);

    const rateLimitCheck = await rateLimiter.checkLimits(agentId, agentTier, {
      cost: rateLimitCost,
      characters: characterCount
    });

    if (!rateLimitCheck.allowed) {
      console.warn(`⏱️ Rate limit exceeded for agent ${agentId}: ${rateLimitCheck.reason}`);


      return NextResponse.json({
        success: false,
        error: rateLimitCheck.reason || 'Rate limit exceeded',
        retryAfter: rateLimitCheck.retryAfter
      }, {
        status: 429,
        headers: {
          'Retry-After': rateLimitCheck.retryAfter?.toString() || '60',
          ...rateLimitCheck.headers
        }
      });
    }

    // Free previews are deliberately short and ephemeral. The 500-character
    // cap must be enforced server-side as well as in the browser shell.
    if (preview === true && text.length > 500) {
      return NextResponse.json({
        success: false,
        error: "Preview text is limited to 500 characters"
      }, { status: 400 });
    }

    // Estimate and validate audio duration
    const estimatedDurationMs = Math.ceil(text.length / CHARS_PER_SECOND) * 1000;
    const maxDurationMs = requestMaxDurationMs ?? AUDIO_CONFIG.MAX_DURATION_MS;

    if (estimatedDurationMs > maxDurationMs) {
      return NextResponse.json({
        success: false,
        error: `Estimated audio duration (${Math.ceil(estimatedDurationMs / 1000)}s) exceeds maximum allowed (${maxDurationMs / 1000}s)`
      }, { status: 400 });
    }

    const recordingId = `voc_${Date.now()}_${generateContentHash(text, voiceId, effectiveAgentAddress || (preview === true ? "preview" : "unpaid")).slice(0, 8)}`;

    // Canonical public metered price. Legacy token discounts are disabled in
    // the focused x402-only payment router.
    const quote = await paymentRouter.getQuote(effectiveAgentAddress, 'voice_generation', characterCount);
    const actualCost = quote.estimatedCost;


    // x402 payment header was read earlier for scoped idempotency.
    const paymentHeader = x402PaymentHeader;

    if (paymentHeader) {
      console.log('[vocalize] x402 payment attempt detected');
      
      // Handle standard x402 payment
      if (x402PaymentHeader) {
        console.log('[vocalize] Processing x402 payment');
        
        const payment = parsePaymentHeader(x402PaymentHeader) as X402PaymentPayload | null;

        if (!payment) {
          console.error('[vocalize] Invalid X-PAYMENT header format');
          return NextResponse.json({
            success: false,
            error: 'Invalid payment header. X-PAYMENT must be JSON (or base64-encoded JSON) in the standard x402 wire format or the legacy VOISSS flat format.',
            expectedFormat: {
              x402Version: 1,
              scheme: "exact",
              network: "base",
              payload: {
                signature: "0x...(EIP-712 TransferWithAuthorization signature)",
                authorization: {
                  from: "0x...(your agent address)",
                  to: "0x...(payTo from 402 response)",
                  value: "100",
                  validAfter: "0",
                  validBefore: "9999999999",
                  nonce: "0x...(random 32-byte hex)"
                }
              }
            }
          }, { status: 400 });
        }

        if (payment.from.toLowerCase() !== effectiveAgentAddress.toLowerCase()) {
          return NextResponse.json({
            success: false,
            error: 'x402 payment sender must match agentAddress. Use the payer/control wallet as agentAddress.',
            details: { from: payment.from, agentAddress: effectiveAgentAddress },
          }, { status: 400 });
        }

        x402AuthorizationLockKey = vocalizeX402AuthorizationLock.keyFor(payment.from, payment.nonce);
        if (!vocalizeX402AuthorizationLock.tryAcquire(x402AuthorizationLockKey)) {
          return NextResponse.json({
            success: false,
            error: 'This x402 payment authorization is already being processed. Do not sign or send a replacement payment; retry after the in-flight request finishes, or recover a settled receipt by paymentNonce.',
            code: 'PAYMENT_AUTHORIZATION_IN_FLIGHT',
          }, { status: 409 });
        }

        // Durable payment-nonce replay recovery. Verification alone does not
        // consume the nonce, so without this check a retried authorization can
        // pass verification, incur paid provider generation, and only then fail
        // settlement because the nonce was already used. A settled receipt is
        // the canonical recovery artifact across serverless restarts.
        const priorReceipts = await listLicenseReceipts({
          paymentNonce: payment.nonce,
          licenseeAddress: payment.from,
          limit: 1,
        });
        const priorReceipt = priorReceipts.find((receipt) =>
          receipt.payment.paymentNonce?.toLowerCase() === payment.nonce.toLowerCase() &&
          receipt.payment.payer?.toLowerCase() === payment.from.toLowerCase()
        );
        if (priorReceipt) {
          console.log('[vocalize] returning settled receipt for x402 payment nonce replay');
          return responseFromSettledReceipt(priorReceipt, req.nextUrl.origin);
        }

        // Create requirements for verification. A missing recipient is a
        // service configuration failure, not a payer error.
        const x402PayTo = process.env.X402_PAY_TO_ADDRESS?.trim();
        if (!x402PayTo) return x402PayToNotConfiguredResponse();
        const x402Client = (await import('@voisss/shared')).getX402Client();
        const requirements = x402Client.createRequirements(
          `${req.nextUrl.origin}/api/agents/vocalize`,
          actualCost,
          x402PayTo,
          `Voice generation: ${characterCount} characters`
        );

        console.log('[vocalize] Verifying x402 payment:', {
          from: payment.from,
          to: payment.to,
          value: payment.value,
          expectedValue: actualCost.toString(),
        });

        // Verify the x402 authorization before doing paid generation work. It is
        // settled inside generateAndReturnVoice only after generation and storage
        // succeed, immediately before the output is exposed.
        const paymentResult = await paymentRouter.verifyX402Payment(
          effectiveAgentAddress,
          'voice_generation',
          characterCount,
          payment,
          requirements
        );

        if (!paymentResult.success) {
          console.error('[vocalize] x402 payment failed:', paymentResult.error);
          return NextResponse.json({
            success: false,
            error: paymentResult.error || 'Payment failed',
            details: {
              method: 'x402',
              from: payment.from,
              to: payment.to,
              value: payment.value,
              expectedValue: actualCost.toString(),
            }
          }, { status: 402 });
        }

        console.log('[vocalize] x402 payment authorization verified, generating voice');

        // Bind the receipt to the payer+authorization nonce. If the response is
        // lost after settlement, the payer can recover the artifact through
        // /api/licenses/receipts?paymentNonce=... instead of repaying blindly.
        const paymentReceiptId = `licrcpt_x402_${createHash('sha256')
          .update(`${payment.from.toLowerCase()}:${payment.nonce.toLowerCase()}`)
          .digest('hex')}`;

        // Payment successful, generate voice
        const response = await generateAndReturnVoice(
          text,
          generationVoiceId,
          effectiveAgentAddress,
          characterCount,
          paymentResult.cost,
          'x402',
          req,
          undefined,
          undefined,
          undefined,
          recordingId,
          agentTier,
          paymentResult.baseCost,
          paymentResult.discountApplied,
          generationOptions,
          payment.from,
          payment.nonce,
          paymentReceiptId,
          async () => {
            const settlement = await paymentRouter.settleX402Payment(
              effectiveAgentAddress,
              'voice_generation',
              characterCount,
              payment,
              requirements
            );
            return {
              success: settlement.success,
              txHash: settlement.txHash,
              error: settlement.error,
            };
          }
        );

        // Cache successful result for idempotency
        if (scopedIdempotencyKey) {
          const resultBody = await response.clone().json();
          if (resultBody.success) {
            idempotencyCache.set(scopedIdempotencyKey!, {
              result: resultBody,
              expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
            });
          }
        }

        return response;
      }
    }


    // No payment header - check if we can process without x402
    if (preview === true) {
      console.log(`✨ Streaming preview without payment (gasless magic moment)`);
      return streamPreviewVoice(
        text,
        generationVoiceId,
        effectiveAgentAddress,
        characterCount,
        recordingId,
        req,
        generationOptions
      );
    }

    if (quote.recommendedMethod !== 'x402') {
      // Try credits or tier
      const paymentResult = await paymentRouter.process({
        userAddress: effectiveAgentAddress,
        service: 'voice_generation',
        quantity: characterCount,
        metadata: { voiceId },
      });

      if (paymentResult.success) {
        // Payment successful via credits or tier
        const response = await generateAndReturnVoice(
          text,
          generationVoiceId,
          effectiveAgentAddress,
          characterCount,
          paymentResult.cost,
          paymentResult.method,
          req,
          undefined,
          paymentResult.remainingCredits,
          paymentResult.tier,
          recordingId,
          agentTier,
          paymentResult.baseCost,
          paymentResult.discountApplied,
          generationOptions
        );

        // Cache successful result for idempotency
        if (scopedIdempotencyKey) {
          const resultBody = await response.clone().json();
          if (resultBody.success) {
            idempotencyCache.set(scopedIdempotencyKey!, {
              result: resultBody,
              expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
            });
          }
        }

        return response;
      }

      // Payment failed but might have fallback
      if (!paymentResult.fallbackAvailable) {
        return NextResponse.json({
          success: false,
          error: paymentResult.error || 'Payment failed'
        }, { status: 402 });
      }
    }

    // Return standard x402 payment requirements.
    const x402PayTo = process.env.X402_PAY_TO_ADDRESS?.trim();
    if (!x402PayTo) return x402PayToNotConfiguredResponse();
    const x402Client = (await import('@voisss/shared')).getX402Client();
    const requirements = x402Client.createRequirements(
      `${req.nextUrl.origin}/api/agents/vocalize`,
      actualCost,
      x402PayTo,
      `Voice generation: ${characterCount} characters`
    );

    return createPaymentRequiredResponse(requirements) as NextResponse<VocalizeResponse>;


  } catch (error: unknown) {
    console.error("Vocalize API error:", error);


    // Handle Zod validation errors
    if (error && typeof error === 'object' && 'issues' in error) {
      const zodError = error as { issues: Array<{ message: string }> };
      return NextResponse.json({
        success: false,
        error: `Invalid request: ${zodError.issues.map((e: any) => e.message).join(", ")}`
      }, { status: 400 });
    }

    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : "Internal server error"
    }, { status: 500 });
  } finally {
    if (x402AuthorizationLockKey) {
      vocalizeX402AuthorizationLock.release(x402AuthorizationLockKey);
    }
  }
}

/**
 * Stream a preview directly from ElevenLabs — audio/mpeg pass-through, no
 * IPFS upload (previews are ephemeral; provenance only matters for paid
 * generations). Cuts time-to-audio by the entire storage roundtrip.
 */
async function streamPreviewVoice(
  text: string,
  voiceId: string,
  agentAddress: string,
  characterCount: number,
  recordingId: string | undefined,
  req: NextRequest,
  generationOptions?: GenerationOptions
): Promise<Response> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      success: false,
      error: "Voice service not configured"
    }, { status: 500 });
  }

  const model = resolveModel({
    requested: generationOptions?.model,
    isFree: true,
    textLength: text.length,
  });
  const voiceSettings = settingsForModel(model, styleForArchetype(generationOptions?.archetype, {
    stability: generationOptions?.stability,
    similarity_boost: generationOptions?.similarity_boost,
  }));
  const ttsText = applyAudioTags(text, {
    model,
    archetype: generationOptions?.archetype,
    audioTags: generationOptions?.audioTags,
  });

  const ttsResponse = await synthesizeVoice(apiKey, voiceId, ttsText, model, voiceSettings, true);

  if (!ttsResponse.ok || !ttsResponse.body) {
    const errorText = await ttsResponse.text().catch(() => "");
    console.error("ElevenLabs preview stream error:", {
      status: ttsResponse.status,
      responseText: errorText,
      voiceId,
    });
    return NextResponse.json({
      success: false,
      error: `Voice generation failed: ${ttsResponse.status}`
    }, { status: ttsResponse.status });
  }

  const agentId = agentAddress || getIdentifier(req);
  const finalRecordingId = recordingId || `voc_${Date.now()}_${generateContentHash(text, voiceId, agentId).slice(0, 8)}`;


  return new Response(ttsResponse.body, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'no-store',
      'X-Voisss-Model': model,
      'X-Voisss-Recording-Id': finalRecordingId,
    },
  });
}

function x402PayToNotConfiguredResponse(): NextResponse<VocalizeResponse> {
  return NextResponse.json({
    success: false,
    error: 'Paid generation is unavailable because X402_PAY_TO_ADDRESS is not configured. No payment was verified or settled.',
  }, { status: 503 });
}

/**
 * Reconstruct the paid-generation response from a settled license receipt.
 * x402 verification does not consume an authorization nonce; settlement does.
 * Checking the durable receipt store before provider generation prevents a
 * retry/serverless restart from burning ElevenLabs spend merely to fail at
 * settlement with "nonce already used".
 */
function responseFromSettledReceipt(
  receipt: VoiceLicenseReceipt,
  origin: string
): NextResponse<VocalizeResponse> {
  const costUnits = BigInt(receipt.payment.costUnits);
  const manifestUri = receipt.license.manifestUri ||
    `${origin}/api/licenses/manifest?voiceId=${encodeURIComponent(receipt.voice.requestedVoiceId || receipt.voice.id)}`;

  return NextResponse.json({
    success: true,
    data: {
      audioUrl: receipt.usage.output.audioUrl,
      contentHash: receipt.usage.output.legacyContentHash || receipt.usage.output.audioSha256,
      cost: formatUSDC(costUnits),
      costAtomicUsdc: receipt.payment.costUnits,
      baseCostAtomicUsdc: receipt.payment.costUnits,
      characterCount: receipt.usage.characterCount,
      paymentMethod: receipt.payment.method,
      model: receipt.usage.model,
      recordingId: receipt.usage.recordingId,
      ...(receipt.usage.output.ipfsHash && { ipfsHash: receipt.usage.output.ipfsHash }),
      ...(receipt.payment.txHash && { txHash: receipt.payment.txHash }),
      license: {
        manifestHash: receipt.license.manifestHash,
        manifestUri,
        manifest: receipt.license.manifest,
        receipt,
      },
      reusedPaymentNonce: true,
    },
  }, {
    headers: {
      'X-Payment-Nonce-Replay': 'true',
    },
  });
}

/**
 * Generate voice using ElevenLabs and return response
 */
async function generateAndReturnVoice(
  text: string,
  voiceId: string,
  agentAddress: string,
  characterCount: number,
  cost: bigint,
  paymentMethod: string,
  req: NextRequest,
  txHash?: string,
  remainingCredits?: bigint,
  tier?: string,
  recordingId?: string,
  agentTier?: keyof import('@voisss/shared/services/agent-rate-limiter').AgentTierLimits,
  baseCost?: bigint,
  discountApplied?: number,
  generationOptions?: GenerationOptions,
  payerAddress?: string,
  paymentNonce?: string,
  paymentReceiptId?: string,
  settlePayment?: () => Promise<{ success: boolean; txHash?: string; error?: string }>
): Promise<NextResponse<VocalizeResponse>> {
  const agentId = agentAddress || getIdentifier(req);
  const licenseContextPromise = resolveVoiceLicenseContext(voiceId, req.nextUrl.origin);

  try {
    // Validate API key
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        success: false,
        error: "Voice service not configured"
      }, { status: 500 });
    }

    // Generate audio using ElevenLabs — free tiers route to flash (cheaper,
    // faster), paid to v3; archetype shapes stability/style/speed.
    const isFreeTier = cost === BigInt(0) || paymentMethod === 'preview';
    const model = resolveModel({
      requested: generationOptions?.model,
      isFree: isFreeTier,
      textLength: text.length,
    });
    const voiceSettings = settingsForModel(model, styleForArchetype(generationOptions?.archetype, {
      stability: generationOptions?.stability,
      similarity_boost: generationOptions?.similarity_boost,
    }));

    const ttsText = applyAudioTags(text, {
      model,
      archetype: generationOptions?.archetype,
      audioTags: generationOptions?.audioTags,
    });

    let ttsResponse = await synthesizeVoice(apiKey, voiceId, ttsText, model, voiceSettings);

    // One fallback shot: if the voice/model combo is rejected, retry on the
    // stable multilingual model with neutral settings.
    if (!ttsResponse.ok && model !== FALLBACK_MODEL) {
      const errBody = await ttsResponse.clone().text().catch(() => "");
      if (ttsResponse.status === 422 || /model|voice/i.test(errBody)) {
        console.warn(`[vocalize] ${model} rejected (${ttsResponse.status}) — retrying on ${FALLBACK_MODEL}`);
        ttsResponse = await synthesizeVoice(apiKey, voiceId, text, FALLBACK_MODEL, {
          stability: 0.5,
          similarity_boost: 0.5,
        });
      }
    }

    if (!ttsResponse.ok) {
      const errorText = await ttsResponse.text().catch(() => "");
      console.error("ElevenLabs TTS Error:", {
        status: ttsResponse.status,
        statusText: ttsResponse.statusText,
        responseText: errorText,
        voiceId,
        agentAddress,
      });

      let userFriendlyMessage = `Voice generation failed: ${ttsResponse.status}`;
      if (errorText.includes("quota")) {
        userFriendlyMessage = "Voice service quota exceeded. Please try again later.";
      } else if (ttsResponse.status === 401) {
        userFriendlyMessage = "Voice service authentication failed.";
      } else if (ttsResponse.status === 422) {
        userFriendlyMessage = "Invalid voice ID or text content.";
      }

      return NextResponse.json({
        success: false,
        error: userFriendlyMessage
      }, { status: ttsResponse.status });
    }

    // Get audio data
    const audioBuffer = await ttsResponse.arrayBuffer();
    const audioSha256 = await sha256Hex(new Uint8Array(audioBuffer));

    // Generate content hash
    const contentHash = generateContentHash(text, voiceId, agentId);
    const finalRecordingId = recordingId || `voc_${Date.now()}_${contentHash.slice(0, 8)}`;

    // Upload to IPFS with robust retry logic and fallback providers
    let audioUrl: string;
    let ipfsHash: string | undefined;

    try {
      // Use robust IPFS service with retry logic and fallbacks
      const { createRobustIPFSService } = await import('@voisss/shared/services/ipfs-service');
      const robustIpfsService = createRobustIPFSService();

      // Fallback provider credentials are not interchangeable across IPFS
      // vendors. Paid generation therefore uses only the explicitly configured
      // provider; a failed durable upload returns 503 before settlement rather
      // than silently writing to the wrong credential/account.
      const uploadResult = await robustIpfsService.uploadAudio(
        Buffer.from(audioBuffer),
        {
          filename: `${finalRecordingId}.mp3`,
          mimeType: 'audio/mpeg',
          duration: Math.ceil(text.length / 2.5), // Estimate duration
        },
        {
          maxRetries: 3,
          retryDelay: 1000,
          fallbackProviders: [],
        }
      );

      ipfsHash = uploadResult.hash;
      audioUrl = uploadResult.url;

      console.log(`✅ IPFS upload successful: ${ipfsHash}`);

    } catch (uploadError) {
      console.error("🚨 All IPFS upload attempts failed; withholding paid output before settlement:", uploadError);

      // Paid generation must not charge for a process-local temporary URL that
      // can disappear with the serverless instance. Verification did not move
      // funds, and settlement below is never attempted on this path; the
      // platform absorbs the failed generation/storage attempt rather than
      // exposing non-durable paid output.
      return NextResponse.json({
        success: false,
        error: "Audio generation succeeded but durable storage failed. You have not been charged by VOISSS; retry after storage is configured or healthy.",
      }, { status: 503 });
    }

    // Payment settlement happens only after generation and storage succeed.
    // Verification alone does not transfer USDC or consume the authorization
    // nonce; if settlement fails, the generated output must not be exposed.
    let finalTxHash = txHash;
    if (settlePayment) {
      const settlement = await settlePayment();
      if (!settlement.success || !settlement.txHash) {
        console.error('[vocalize] x402 settlement failed after generation; withholding paid output:', settlement.error);
        return NextResponse.json({
          success: false,
          error: settlement.error || 'Payment settlement failed. You have not been charged by VOISSS; retry with a fresh x402 authorization.',
        }, { status: 402 });
      }
      finalTxHash = settlement.txHash;
    }

    let licenseErrorMessage: string | undefined;
    let licenseEvidence:
      | {
          manifestHash: string;
          manifestUri: string;
          manifest: Awaited<ReturnType<typeof buildVoiceLicenseManifestBundle>>['manifest'];
          receipt: Awaited<ReturnType<typeof createVoiceLicenseReceipt>>;
        }
      | undefined;

    try {
      const licenseContext = await licenseContextPromise;
      const manifestUri = `${req.nextUrl.origin}/api/licenses/manifest?voiceId=${encodeURIComponent(voiceId)}`;
      const { manifest, manifestHash } = await buildVoiceLicenseManifestBundle(licenseContext, { manifestUri });
      const draftReceipt = await createVoiceLicenseReceipt({
        ...(paymentReceiptId && { receiptId: paymentReceiptId }),
        context: licenseContext,
        manifest,
        manifestHash,
        manifestUri,
        requestedVoiceId: voiceId,
        licenseeAddress: agentAddress || payerAddress,
        agentId: req.headers.get('X-Agent-ID')?.trim().slice(0, 128) || undefined,
        characterCount,
        recordingId: finalRecordingId,
        model,
        output: {
          audioUrl,
          audioSha256,
          ...(ipfsHash && { ipfsHash }),
          legacyContentHash: contentHash,
        },
        payment: {
          method: paymentMethod,
          costUnits: cost.toString(),
          ...(finalTxHash && { txHash: finalTxHash }),
          ...((payerAddress || agentAddress) && { payer: payerAddress || agentAddress }),
          ...(process.env.X402_PAY_TO_ADDRESS && { payee: process.env.X402_PAY_TO_ADDRESS }),
          ...(paymentNonce && { paymentNonce }),
        },
      });
      const receiptUri = `${req.nextUrl.origin}/api/licenses/receipts?receiptId=${encodeURIComponent(draftReceipt.receiptId)}`;
      const receiptStorage = await saveLicenseReceipt(draftReceipt, receiptUri);
      const receipt = finalizeVoiceLicenseReceiptStorage(draftReceipt, receiptStorage, receiptUri);

      licenseEvidence = {
        manifestHash,
        manifestUri,
        manifest,
        receipt,
      };
    } catch (licenseError) {
      licenseErrorMessage = licenseError instanceof Error ? licenseError.message : String(licenseError);
      console.warn('[vocalize] license receipt generation failed; continuing with audio response:', licenseError);
    }

    // Log the successful generation
    console.log(`Voice generated for agent ${agentId}:`, {
      characterCount,
      cost: formatUSDC(cost),
      paymentMethod,
      model,
      voiceId,
      contentHash,
      ipfsHash,
      tier: agentTier,
      discount: discountApplied ? `${Math.floor(discountApplied * 100)}%` : 'none',
    });

    const result = {
      success: true,
      data: {
        audioUrl,
        contentHash,
        cost: formatUSDC(cost),
        costAtomicUsdc: cost.toString(),
        baseCost: baseCost ? formatUSDC(baseCost) : undefined,
        baseCostAtomicUsdc: baseCost?.toString(),
        discountApplied,
        characterCount,
        paymentMethod,
        model,
        recordingId: finalRecordingId,
        ...(ipfsHash && { ipfsHash }),
        ...(finalTxHash && { txHash: finalTxHash }),
        ...(licenseEvidence && {
          license: {
            manifestHash: licenseEvidence.manifestHash,
            manifestUri: licenseEvidence.manifestUri,
            manifest: licenseEvidence.manifest,
            receipt: licenseEvidence.receipt,
          },
        }),
        ...(licenseErrorMessage && {
          licenseError: 'Audio generation succeeded, but license evidence generation failed. Do not treat this output as rights-cleared until license evidence is regenerated or verified.',
        }),
        ...(remainingCredits !== undefined && { 
          creditBalance: formatUSDC(remainingCredits),
          creditBalanceAtomicUsdc: remainingCredits.toString()
        }),
        ...(tier && { tier }),
        ...(agentTier && { agentTier }),
      }
    };

    return NextResponse.json(result);

  } catch (error) {
    console.error("Voice generation error:", error);

    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : "Voice generation failed"
    }, { status: 500 });
  }
}

/**
 * GET /api/agents/vocalize?agentAddress=0x...
 * 
 * Get agent credit information and pricing
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    // Get agent address from query params
    const { searchParams } = new URL(req.url);
    const agentAddress = searchParams.get('agentAddress');

    if (!agentAddress || !/^0x[a-fA-F0-9]{40}$/.test(agentAddress)) {
      return NextResponse.json({
        success: false,
        error: "Valid agent address required"
      }, { status: 400 });
    }

    // Get quote for sample voice generation (1000 characters)
    const sampleChars = 1000;
    const quote = await paymentRouter.getQuote(agentAddress, 'voice_generation', sampleChars);

    // Credit state is exposed only for the explicit local-development escape hatch.
    const creditBalance = devCreditsEnabled()
      ? await paymentRouter.getCreditBalance(agentAddress)
      : 0n;

    return NextResponse.json({
      success: true,
      data: {
        agentAddress,
        pricingMode: devCreditsEnabled() ? 'ephemeral_dev_credits_or_x402' : 'x402_only',
        costUnit: 'atomic_usdc',
        ...(devCreditsEnabled()
          ? {
              creditBalance: formatUSDC(creditBalance),
              creditBalanceAtomicUsdc: creditBalance.toString(),
              creditCustody: 'ephemeral_dev_memory',
            }
          : {}),
        costPerCharacter: formatUSDC(SERVICE_COSTS.voice_generation.unitCost || 0n),
        costPerCharacterAtomicUsdc: (SERVICE_COSTS.voice_generation.unitCost || 0n).toString(),
        sampleCost: {
          characters: sampleChars,
          baseUsdc: formatUSDC(quote.baseCost),
          usdc: formatUSDC(quote.estimatedCost),
          atomicUsdc: quote.estimatedCost.toString(),
          formatted: formatUSDC(quote.estimatedCost),
        },
        availablePaymentMethods: quote.availableMethods,
        recommendedMethod: quote.recommendedMethod,
      }
    });

  } catch (error: unknown) {
    console.error("Get agent info error:", error);
    return NextResponse.json({
      success: false,
      error: "Failed to get agent information"
    }, { status: 500 });
  }
}

// Helper functions
function generateContentHash(text: string, voiceId: string, agentAddress: string): string {
  const data = `${text}:${voiceId}:${agentAddress}:${Date.now()}`;
  return createHash('sha256').update(data).digest('hex');
}

// Export supported HTTP methods
export const dynamic = 'force-dynamic';
