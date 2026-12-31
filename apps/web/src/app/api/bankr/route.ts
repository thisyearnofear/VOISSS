import { NextResponse } from "next/server";

function retired() {
  return NextResponse.json(
    {
      success: false,
      configured: false,
      error: "Bankr integration surface is retired",
      reason:
        "This hackathon-era operations endpoint exposed wallet, portfolio, prompting, and token-preview capabilities outside the focused voice licensing product. It is disabled rather than left as an unauthenticated integration shell.",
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
