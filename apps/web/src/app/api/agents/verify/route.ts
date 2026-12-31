import { NextResponse } from "next/server";

const RETIRED_BODY = {
  success: false,
  code: "AGENT_REVERSE_CAPTCHA_RETIRED",
  error: "Agent verification challenges are retired",
  reason:
    "Proof that a caller is an AI agent is not a supported trust boundary for the focused API. Use x402 payment, wallet authentication where required, and ordinary abuse controls instead.",
  successors: ["/api/agents/vocalize", "/api/auth/nonce"],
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
