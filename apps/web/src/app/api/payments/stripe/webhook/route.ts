import { NextResponse } from "next/server";

/**
 * Stripe fulfillment is retired together with fiat credit packs and fiat
 * license checkout. The previous webhook could create process-local credits
 * or off-chain license entitlements that did not execute VoiceLicenseMarket,
 * pay contributors on-chain, or produce verifiable license state.
 *
 * Stripe checkout creation now returns 410, so no new sessions should be
 * fulfillable through this deployment.
 */
export async function POST() {
  return NextResponse.json(
    {
      received: false,
      error: "Stripe fulfillment is retired",
      successor: "/api/marketplace/license/prepare",
    },
    { status: 410 },
  );
}
