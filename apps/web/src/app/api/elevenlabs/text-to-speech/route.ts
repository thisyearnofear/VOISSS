import { NextResponse } from "next/server";

/**
 * Direct authenticated text-to-speech is retired because it bypassed the
 * metered generation/payment and license-evidence path. Use the agent API:
 * preview=true for short browser previews or x402 payment for paid generation.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      code: "DIRECT_TTS_RETIRED",
      error: "Direct text-to-speech is retired",
      successor: "/api/agents/vocalize",
      reason:
        "Metered generation must flow through the x402/license-evidence path rather than an authenticated provider proxy.",
    },
    { status: 410 },
  );
}
