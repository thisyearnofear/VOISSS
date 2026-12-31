import { NextResponse } from "next/server";

/**
 * Retired placeholder webhook. The previous implementation acknowledged logs
 * without verifying signatures or updating durable marketplace state, which
 * made it misleading as production infrastructure. Marketplace discovery is
 * currently read through the marketplace indexer path instead.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      code: "ALCHEMY_WEBHOOK_RETIRED",
      error: "Alchemy marketplace webhook is retired",
      reason:
        "This endpoint did not verify or persist marketplace events. Use the live marketplace indexer/read path rather than treating this placeholder as operational infrastructure.",
    },
    { status: 410 },
  );
}

export const dynamic = 'force-dynamic';
