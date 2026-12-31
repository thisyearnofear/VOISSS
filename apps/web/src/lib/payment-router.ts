import { createPaymentRouter } from "@voisss/shared";

/**
 * Ephemeral prepaid credits exist only for explicit local development. They
 * are process-memory and must never be enabled in production/serverless use.
 */
export function devCreditsEnabled(): boolean {
  return (
    process.env.VOISSS_ENABLE_DEV_CREDITS === "true" &&
    process.env.NODE_ENV !== "production"
  );
}

/**
 * Payment routing for voice generation. Standard traffic is x402-only.
 * Ephemeral credits are consulted only when the local-development escape
 * hatch is on; Dynamic server-custody signing is retired.
 */
export function createVocalizePaymentRouter() {
  const creditsEnabled = devCreditsEnabled();
  return createPaymentRouter({
    preference: creditsEnabled ? "credits_first" : "x402_only",
    x402PayTo: process.env.X402_PAY_TO_ADDRESS || "",
    creditsEnabled,
    tokenTierPricingEnabled: false,
  });
}
