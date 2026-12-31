import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getMarketplaceCatalog,
  type MarketplaceVoice,
} from "@/lib/marketplace-indexer";
import {
  getIdentifier,
  getRateLimitHeaders,
  rateLimiters,
} from "@/lib/rate-limit";
import { requireAuth } from "@/lib/auth";
import rubric from "@/lib/matching/rubric.v1.json";
import { heuristicMatch } from "@/lib/matching/heuristic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPESAFE_API_URL =
  process.env.TYPESAFE_API_URL || "https://api.typesafe.ai/v1/systemone";
const TYPESAFE_MODEL = process.env.TYPESAFE_MODEL || "jev-latest";
const GATEWAY_MODEL = "typesafe-ai/jev";

// Fan-out is bounded so a large catalog can't blow up token spend per call.
const MAX_VOICES_PER_CALL = 40;
const MIN_BRIEF_LENGTH = 3;
const MAX_BRIEF_LENGTH = 1000;
const MAX_FIELD_LENGTH = 200;

const URGENCY_LEVELS = [
  "Relaxed, unhurried, evergreen",
  "Moderate, purposeful pace",
  "Urgent, high-energy, time-sensitive",
];

// Rubric dimensions are neutral acoustic/prosodic attributes — demographics
// are deliberately excluded (see rubric.v1.json excluded_dimensions).
const DIMENSIONS = Object.keys(rubric.dimensions) as Array<
  keyof typeof rubric.dimensions
>;
const DIM_LEVELS = ["low", "medium", "high"];

// use_case choices map onto rubric archetypes; wellness briefs use the
// meditation archetype's low-arousal/high-warmth profile.
const USE_CASE_TO_ARCHETYPE: Record<string, keyof typeof rubric.archetypes> = {
  advertising: "advertising",
  narration: "narration",
  assistant: "assistant",
  character: "character",
  podcast: "podcast",
  wellness: "meditation",
};

// Minimal shape a voice needs to be scored — chain listings are mapped into
// this, and callers may pass their own catalog directly (B2B roster matching).
interface ScorableVoice {
  id: string;
  title?: string;
  tone?: string;
  pitch?: string;
  language?: string;
  accent?: string;
  tags?: string[];
  licenseType?: string;
}

// Listings change rarely; cache briefly so keystroke-level calls only pay for
// the Jev round-trip, not a fresh chain/indexer scan.
let listingsCache: { voices: MarketplaceVoice[]; at: number } | null = null;
const LISTINGS_TTL_MS = 30_000;

// Remote evaluator responses are expensive and deterministic for the same
// brief/catalog. Cache complete response data briefly so repeated keystrokes,
// retries, and multiple visitors do not multiply provider spend. This is a
// cost/cache layer only — not a durable analytics store.
const MATCH_CACHE_TTL_MS = 10 * 60_000;
const MATCH_CACHE_MAX_ENTRIES = 200;
const matchCache = new Map<string, { at: number; data: unknown }>();

function matchCacheKey(brief: string, voices: ScorableVoice[]): string {
  const canonicalVoices = voices.map((voice) => ({
    id: voice.id,
    title: voice.title,
    tone: voice.tone,
    pitch: voice.pitch,
    language: voice.language,
    accent: voice.accent,
    tags: voice.tags,
    licenseType: voice.licenseType,
  }));
  return createHash('sha256')
    .update(JSON.stringify({ brief: brief.trim().toLowerCase(), voices: canonicalVoices }))
    .digest('hex');
}

function readMatchCache(key: string): unknown | null {
  const hit = matchCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= MATCH_CACHE_TTL_MS) {
    matchCache.delete(key);
    return null;
  }
  return hit.data;
}

function writeMatchCache(key: string, data: unknown) {
  if (matchCache.size >= MATCH_CACHE_MAX_ENTRIES) {
    const oldest = matchCache.keys().next().value;
    if (oldest) matchCache.delete(oldest);
  }
  matchCache.set(key, { at: Date.now(), data });
}

async function getCatalogVoices(origin: string): Promise<ScorableVoice[]> {
  if (!listingsCache || Date.now() - listingsCache.at >= LISTINGS_TTL_MS) {
    listingsCache = {
      voices: await getMarketplaceCatalog({}, origin),
      at: Date.now(),
    };
  }
  return listingsCache.voices
    .filter((v) => v.status === "approved")
    .map((v) => ({
      id: v.id,
      title: v.metadata?.title,
      tone: v.voiceProfile?.tone,
      pitch: v.voiceProfile?.pitch,
      language: v.voiceProfile?.language,
      accent: v.voiceProfile?.accent,
      tags: v.voiceProfile?.tags,
      licenseType: v.licenseType,
    }));
}

function cleanString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, MAX_FIELD_LENGTH)
    : undefined;
}

function sanitizeCatalog(input: unknown): ScorableVoice[] | null {
  if (!Array.isArray(input)) {
    return null;
  }
  return input
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
    .map((v) => ({
      id: cleanString(v.id) ?? "",
      title: cleanString(v.title),
      tone: cleanString(v.tone),
      pitch: cleanString(v.pitch),
      language: cleanString(v.language),
      accent: cleanString(v.accent),
      tags: Array.isArray(v.tags)
        ? v.tags
            .map((t) => cleanString(t))
            .filter((t): t is string => !!t)
            .slice(0, 10)
        : undefined,
      licenseType: cleanString(v.licenseType),
    }))
    .filter((v) => v.id)
    .slice(0, MAX_VOICES_PER_CALL);
}

function describeVoice(v: ScorableVoice): string {
  const parts = [
    `"${v.title || `${v.tone || "Professional"} voice`}"`,
    `tone: ${v.tone || "unknown"}`,
    v.pitch ? `pitch: ${v.pitch}` : null,
    `language: ${v.language || "en-US"}`,
    v.accent ? `accent: ${v.accent}` : null,
    v.tags?.length ? `tags: ${v.tags.join(", ")}` : null,
    v.licenseType ? `license: ${v.licenseType}` : null,
  ];
  return parts.filter(Boolean).join("; ");
}

// TypeSafe REST uses "noul"; the AI SDK / AI Gateway path calls the same
// primitive "boolean" and returns `probability` instead of `noul`.
function buildQuestions(voices: ScorableVoice[], flavor: "noul" | "boolean") {
  const questions: Record<string, unknown> = {
    emotion: {
      type: "choice",
      instructions:
        "The emotional register the requester wants the voice to convey",
      criteria: {
        warm: "Warm, intimate, reassuring delivery",
        energetic: "Upbeat, high-energy, excited delivery",
        authoritative: "Confident, expert, commanding delivery",
        calm: "Soothing, unhurried, meditative delivery",
        friendly: "Casual, approachable, conversational delivery",
        dramatic: "Cinematic, intense, story-driven delivery",
      },
    },
    use_case: {
      type: "choice",
      instructions: "What the requester will use the voice for",
      criteria: {
        advertising: "Ads, promos, product marketing",
        narration: "Audiobooks, documentaries, long-form narration",
        assistant: "IVR, voice assistants, product UX",
        character: "Games, animation, character work",
        podcast: "Podcasts, social clips, creator content",
        wellness: "Meditation, sleep, ASMR, wellness",
      },
    },
    urgency: {
      type: "score",
      instructions: "How urgent or high-energy the requested delivery sounds",
      criteria: URGENCY_LEVELS,
    },
  };

  voices.forEach((voice, i) => {
    const desc = describeVoice(voice);
    questions[`fit_${i}`] = {
      type: flavor,
      instructions: `This voice is a good fit for the requester's brief — ${desc}`,
    };
    // Rubric dimension profile — each voice is rated on every neutral
    // dimension; archetype weights turn the profile into an explainable
    // target-distance fit score.
    DIMENSIONS.forEach((dim) => {
      questions[`dim_${dim}_${i}`] = {
        type: "score",
        instructions: `Rate this voice's ${rubric.dimensions[dim].label} — ${desc}`,
        criteria: DIM_LEVELS,
      };
    });
  });

  return questions;
}

interface NormalizedJevResult {
  answers: Record<string, unknown>;
  latencyMs: number;
  model?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

// Free path: Vercel AI Gateway (promo pricing) via AI SDK experimental_evaluate.
async function evaluateViaGateway(
  brief: string,
  voices: ScorableVoice[]
): Promise<NormalizedJevResult> {
  const { experimental_evaluate: evaluate } = await import("ai");
  const questions = buildQuestions(voices, "boolean");

  const started = Date.now();
  const result = await evaluate({
    model: GATEWAY_MODEL,
    state: brief,
    questions: questions as never,
  });
  const latencyMs = Date.now() - started;

  const usage = result.usage
    ? {
        input_tokens: result.usage.inputTokens,
        output_tokens: result.usage.outputTokens,
      }
    : undefined;

  return {
    answers: result.answers as Record<string, any>,
    latencyMs,
    model: result.response?.modelId ?? GATEWAY_MODEL,
    usage,
  };
}

// Direct path: TypeSafe API key.
async function evaluateViaTypeSafe(
  brief: string,
  voices: ScorableVoice[],
  apiKey: string
): Promise<NormalizedJevResult> {
  const questions = buildQuestions(voices, "noul");

  const started = Date.now();
  const res = await fetch(TYPESAFE_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      state: brief,
      model: TYPESAFE_MODEL,
      questions,
    }),
  });
  const latencyMs = Date.now() - started;

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`TypeSafe ${res.status}: ${text.slice(0, 300)}`);
  }

  const payload = await res.json();
  return {
    answers: payload?.answers ?? {},
    latencyMs,
    model: payload?.model ?? TYPESAFE_MODEL,
    usage: payload?.usage ?? undefined,
  };
}

// Noul (direct) answers read `.noul`; boolean (gateway) answers read
// `.probability`. Both are a 0-1 fit probability.
function readFit(answer: any): number | null {
  const v = answer?.noul ?? answer?.probability;
  return typeof v === "number" ? v : null;
}

function readChoice(answer: any) {
  return answer && typeof answer.choice === "string"
    ? { choice: answer.choice, confidence: answer.confidence ?? null }
    : null;
}

function readScore(answer: any) {
  return answer && typeof answer.score === "number"
    ? {
        score: answer.score,
        legend:
          answer.legend ??
          Object.fromEntries(URGENCY_LEVELS.map((l, i) => [String(i), l])),
        confidence: answer.confidence ?? null,
      }
    : null;
}

/**
 * POST /api/marketplace/voice-match
 *
 * Jev intent-matching layer: one System One call fans out a boolean fit-check
 * per listed voice plus Choice/Score questions about the brief itself.
 * Returns a per-voice fit probability (0-1) for live re-ranking.
 *
 * Auth resolution: AI_GATEWAY_API_KEY (free via Vercel AI Gateway) first,
 * then TYPESAFE_API_KEY for the direct TypeSafe API.
 *
 * Body: { brief: string, voices?: ScorableVoice[] }
 * `voices` is optional — supply a catalog to score your own roster. Because
 * custom catalogs turn the endpoint into a paid evaluator, that mode requires
 * caller authentication; public matching uses the live marketplace catalog.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const identifier = getIdentifier(req);
  const rateLimitCheck = await rateLimiters.voiceGeneration.check(identifier);
  if (!rateLimitCheck.success) {
    return NextResponse.json(
      { success: false, error: "Rate limit exceeded" },
      { status: 429, headers: getRateLimitHeaders(rateLimitCheck) }
    );
  }

  const gatewayKey = process.env.AI_GATEWAY_API_KEY;
  const typeSafeKey = process.env.TYPESAFE_API_KEY;
  // Intelligent fallback: when Jev is not configured, return a local rubric replay
  // heuristic so the loom never dead-ends. Provider is explicitly "heuristic".
  const jevConfigured = !!(gatewayKey || typeSafeKey);

  let brief: string;
  let catalog: ScorableVoice[] | null = null;
  try {
    const body = await req.json();
    brief = typeof body?.brief === "string" ? body.brief.trim() : "";
    catalog = sanitizeCatalog(body?.voices);
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  if (brief.length < MIN_BRIEF_LENGTH || brief.length > MAX_BRIEF_LENGTH) {
    return NextResponse.json(
      {
        success: false,
        error: `brief must be ${MIN_BRIEF_LENGTH}-${MAX_BRIEF_LENGTH} characters`,
      },
      { status: 400 }
    );
  }

  if (catalog) {
    try {
      requireAuth(req);
    } catch {
      return NextResponse.json(
        {
          success: false,
          code: "AUTH_REQUIRED",
          error: "Wallet authentication is required to evaluate a caller-supplied roster",
        },
        { status: 401 }
      );
    }
  }

  // Resolve catalog once — used by both Jev and heuristic paths.
  let voices: ScorableVoice[] = [];
  try {
    voices = (
      catalog ??
      (await getCatalogVoices(new URL(req.url).origin))
    ).slice(0, MAX_VOICES_PER_CALL);
  } catch (e) {
    console.warn("[voice-match] catalog fetch failed, falling back to provided catalog only", e);
    voices = (catalog ?? []).slice(0, MAX_VOICES_PER_CALL);
  }

  if (voices.length === 0) {
    return NextResponse.json({
      success: true,
      data: { scores: {}, briefInsights: null, meta: { questionCount: 0, rubric: rubric.version } },
    });
  }

  const cacheKey = matchCacheKey(brief, voices);
  const cached = readMatchCache(cacheKey);
  if (cached) {
    return NextResponse.json({ success: true, data: cached });
  }

  // If Jev is not configured, serve the heuristic immediately — never 503.
  if (!jevConfigured) {
    const h = heuristicMatch(brief, voices, { jevError: "jev_not_configured" });
    console.log(JSON.stringify({ event: "voice_match", mode: "heuristic", reason: "jev_not_configured", archetype: h.archetype, rubric: h.meta.rubric, voiceCount: voices.length, at: new Date().toISOString() }));
    writeMatchCache(cacheKey, h);
    return NextResponse.json({ success: true, data: h });
  }

  // Jev path — with heuristic catch so a gateway/TypeSafe outage still ranks.
  try {
    const result = gatewayKey
      ? await evaluateViaGateway(brief, voices)
      : await evaluateViaTypeSafe(brief, voices, typeSafeKey!);

    const answers = result.answers;

    // Holistic fit probabilities — kept as a sanity signal alongside the
    // rubric-weighted scores.
    const holisticScores: Record<string, number> = {};
    voices.forEach((voice, i) => {
      const fit = readFit(answers[`fit_${i}`]);
      if (fit != null) {
        holisticScores[voice.id] = fit;
      }
    });

    // Rubric pass. Score questions return continuous values ~0-2 across the
    // low/medium/high criteria — normalize to 0-1, then take the weighted
    // distance to the detected archetype's target profile. Fit is therefore
    // explainable: it decomposes into per-dimension reasons.
    const useCaseChoice = readChoice(answers.use_case)?.choice;
    const archetypeKey = (
      (useCaseChoice && USE_CASE_TO_ARCHETYPE[useCaseChoice]) ||
      rubric.fallback_archetype
    ) as keyof typeof rubric.archetypes;
    const archetype = rubric.archetypes[archetypeKey];

    const scores: Record<string, number> = {};
    const dimensionLevels: Record<string, Record<string, number>> = {};
    const reasons: Record<string, string[]> = {};

    voices.forEach((voice, i) => {
      const levels: Record<string, number> = {};
      let weightedDistance = 0;
      let totalWeight = 0;
      const matched: { closeness: number; weight: number; label: string }[] =
        [];

      DIMENSIONS.forEach((dim) => {
        const raw = answers[`dim_${dim}_${i}`] as
          | { score?: number }
          | undefined;
        const s = typeof raw?.score === "number" ? raw.score : null;
        if (s == null) return;
        const level = Math.min(Math.max(s / 2, 0), 1);
        levels[dim] = Math.round(level * 100) / 100;

        const weight = archetype.weights[dim] ?? 0;
        const target = archetype.targets[dim] ?? 0.5;
        if (weight <= 0) return;
        const closeness = 1 - Math.abs(level - target);
        weightedDistance += weight * Math.abs(level - target);
        totalWeight += weight;

        if (closeness >= 0.7) {
          const side = level < 0.4 ? "low" : level > 0.6 ? "high" : null;
          const label =
            side && rubric.reason_labels[dim]?.[side as "low" | "high"];
          if (label) {
            matched.push({ closeness, weight, label });
          }
        }
      });

      dimensionLevels[voice.id] = levels;
      scores[voice.id] =
        totalWeight > 0
          ? Math.round((1 - weightedDistance / totalWeight) * 1000) / 1000
          : 0;
      reasons[voice.id] = matched
        .sort((a, b) => b.weight * b.closeness - a.weight * a.closeness)
        .slice(0, 3)
        .map((m) => m.label);
    });

    // Cost/diagnostic telemetry only. The former match-events/outcome-learning
    // funnel is retired, and raw briefs are not logged because they can contain
    // unreleased scripts or other sensitive creative material.
    const topRanked = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id);
    console.log(
      JSON.stringify({
        event: "voice_match",
        archetype: archetypeKey,
        rubric: rubric.version,
        briefHash: createHash('sha256').update(brief).digest('hex').slice(0, 16),
        voiceCount: voices.length,
        topRanked,
        latencyMs: result.latencyMs,
        at: new Date().toISOString(),
      })
    );

    const responseData = {
      scores,
      holisticScores,
      archetype: archetypeKey,
      dimensionLevels,
      reasons,
      briefInsights: {
        emotion: readChoice(answers.emotion),
        useCase: readChoice(answers.use_case),
        urgency: readScore(answers.urgency),
      },
      meta: {
        latencyMs: result.latencyMs,
        questionCount: voices.length * (1 + DIMENSIONS.length) + 3,
        model: result.model,
        provider: gatewayKey ? "vercel-ai-gateway" : "typesafe",
        rubric: rubric.version,
        usage: result.usage ?? null,
      },
    };
    writeMatchCache(cacheKey, responseData);
    return NextResponse.json({ success: true, data: responseData });
  } catch (error) {
    console.error("[voice-match] Jev error, falling back to heuristic:", error);
    try {
      const h = heuristicMatch(brief, voices, {
        jevError: error instanceof Error ? error.message.slice(0, 200) : "jev_failed",
      });
      console.log(JSON.stringify({ event: "voice_match", mode: "heuristic", reason: "jev_error", archetype: h.archetype, rubric: h.meta.rubric, voiceCount: voices.length, at: new Date().toISOString() }));
      writeMatchCache(cacheKey, h);
      return NextResponse.json({ success: true, data: h });
    } catch (heuristicError) {
      console.error("[voice-match] Heuristic fallback also failed:", heuristicError);
      return NextResponse.json(
        { success: false, error: "Voice matching failed" },
        { status: 500 }
      );
    }
  }
}
