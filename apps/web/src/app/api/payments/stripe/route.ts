import { NextResponse } from "next/server";

const retirement = {
  success: false,
  error: "Prepaid credit checkout is retired",
  replacement: "Use payer-signed x402 payment for /api/agents/vocalize. Card-funded prepaid credits must not be sold until they are backed by a durable credit ledger and correct webhook settlement.",
};

/**
 * Prepaid credit packs were a hackathon shortcut: checkout could collect money
 * while the backing credit balance was process-memory-only. The product now
 * keeps this surface closed rather than selling a balance that is not durable.
 */
export async function POST() {
  return NextResponse.json(retirement, { status: 410 });
}

export async function GET() {
  return NextResponse.json(retirement, { status: 410 });
}
