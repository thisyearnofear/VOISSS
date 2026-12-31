import { NextResponse } from "next/server";

const RETIRED_BODY = {
  success: false,
  code: "AGENT_REGISTRY_RETIRED",
  error: "Agent registration is retired",
  reason:
    "Metered generation uses x402 payment and request-level abuse controls; the legacy registry returned unused API keys and could trust arbitrary wallet addresses without wallet authentication.",
  successors: ["/api/agents/vocalize", "/api/agents/vocalize/quote"],
} as const;

function retired() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export async function GET() {
  return retired();
}

export async function POST() {
  return retired();
}
