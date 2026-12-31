import { NextRequest, NextResponse } from "next/server";

/**
 * Fiat license checkout is retired until it can produce the same verifiable
 * rights and payout evidence as the on-chain purchase path. The previous flow
 * created an off-chain entitlement after Stripe payment; it did not execute
 * VoiceLicenseMarket, pay the contributor on-chain, or make the license state
 * independently verifiable.
 */
export async function POST(request: NextRequest) {
  const replacement = `${request.nextUrl.origin}/api/marketplace/license/prepare`;
  return NextResponse.json(
    {
      success: false,
      error: "Fiat license checkout is retired",
      replacement,
      reason:
        "Use VoiceLicenseMarket on Base for contributor licenses today. Fiat licensing needs a compliant payout and rights-receipt design before it can be offered without weakening provenance.",
    },
    { status: 410 },
  );
}
