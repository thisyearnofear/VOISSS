import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RETIRED_BODY = {
  success: false,
  code: "VOICE_MATCH_GPT_RETIRED",
  error: "The public GPT comparison evaluator is retired",
  reason:
    "The comparison endpoint duplicated marketplace matching cost and exposed a general LLM benchmarking surface that is not part of the focused rights-evidenced voice product. Use /api/marketplace/voice-match for production matching.",
  successor: "/api/marketplace/voice-match",
} as const;

export async function POST() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export async function GET() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}
