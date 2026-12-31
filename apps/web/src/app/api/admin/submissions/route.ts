import { NextResponse } from "next/server";

function retired() {
  return NextResponse.json(
    {
      success: false,
      error: "Mission submission administration is retired",
      reason:
        "VOISSS no longer operates mission submissions or engagement rewards. Contributor licensing administration should be rebuilt around durable license and consent records before moderation or payout tooling is exposed.",
    },
    { status: 410 },
  );
}

export async function GET() {
  return retired();
}

export async function POST() {
  return retired();
}
