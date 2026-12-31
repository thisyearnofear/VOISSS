import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Marketplace synthesis is retired",
      successor: "/api/agents/vocalize",
      reason:
        "The licensed-voice synthesis endpoint was never implemented and cannot honestly remain advertised. Use the canonical metered vocalize flow, which returns license evidence where available.",
    },
    { status: 410 },
  );
}

export const dynamic = 'force-dynamic';
