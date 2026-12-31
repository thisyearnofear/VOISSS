import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "ENGAGEMENT_RETIRED",
      message: 'Engagement metrics, achievements, streaks, leaderboards, notifications, shares, and referral conversion tracking are retired. They were outside the focused voice license-evidence product and were not durable payable entitlements.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() { return gone(); }
export async function POST() { return gone(); }
