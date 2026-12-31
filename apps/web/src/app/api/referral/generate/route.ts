import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "REFERRALS_RETIRED",
      message: 'Referral generation is retired. The focused product does not operate a durable referral rewards ledger; use direct marketplace, contributor, and developer flows.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() { return gone(); }
