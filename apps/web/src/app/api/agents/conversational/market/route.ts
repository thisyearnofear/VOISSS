import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "MARKET_INTELLIGENCE_RETIRED",
      message: 'Conversational market research is retired. Use the focused voice discovery, manifest, receipt, quote, and vocalize endpoints instead.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() { return gone(); }
