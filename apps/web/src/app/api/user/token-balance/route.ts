import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "TOKEN_GATING_RETIRED",
      message: 'Token-balance tier lookup is retired. Core generation uses public metered x402 pricing rather than token-tier discounts.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() { return gone(); }
