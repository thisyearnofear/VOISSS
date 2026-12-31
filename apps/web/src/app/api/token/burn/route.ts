import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "TOKEN_GATING_RETIRED",
      message: 'Token-burn actions are retired. Core generation is priced through exact x402 USDC payment; token-gated actions are not part of the focused license-evidence product.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() { return gone(); }
