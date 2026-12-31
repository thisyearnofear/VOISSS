import { NextResponse } from "next/server";

const RETIRED_BODY = {
  success: false,
  code: 'MATCH_EVENTS_RETIRED',
  error: 'Marketplace match outcome collection is retired',
  reason:
    'The endpoint only emitted transient structured logs and never durably reweighted matching. Collecting user briefs for a non-functional feedback loop was misleading and unnecessary, so previews do not affect ranking.',
  successor: '/api/marketplace/voice-match',
} as const;

export async function POST() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export async function GET() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export const dynamic = "force-dynamic";
