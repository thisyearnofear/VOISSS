/**
 * GET /api/agents/credits?agentAddress=0x...
 *
 * Returns the experimental prepaid-credit balance. Credits are process-memory
 * development state unless VOISSS_ENABLE_DEV_CREDITS=true outside production;
 * they are not a durable customer balance and are disabled by default.
 */

import { NextRequest, NextResponse } from "next/server";
import { formatUSDC } from "@voisss/shared";
import { createVocalizePaymentRouter, devCreditsEnabled } from "@/lib/payment-router";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paymentRouter = createVocalizePaymentRouter();

export async function GET(req: NextRequest) {
  if (!devCreditsEnabled()) {
    return NextResponse.json(
      {
        success: false,
        error: "Ephemeral prepaid-credit inspection is retired outside explicit local development",
        replacement: "Use x402 payment for /api/agents/vocalize. Prepaid credits require a durable ledger before they can be a production payment rail.",
      },
      { status: 410 },
    );
  }

  const { searchParams } = new URL(req.url);
  const agentAddress = searchParams.get("agentAddress");

  if (!agentAddress || !/^0x[a-fA-F0-9]{40}$/.test(agentAddress)) {
    return NextResponse.json(
      { success: false, error: "Valid agentAddress required (0x + 40 hex)" },
      { status: 400 }
    );
  }

  try {
    // Cheap: quote for 1000 chars so the panel can show per-char cost alongside balance
    const [balanceWei, quote] = await Promise.all([
      paymentRouter.getCreditBalance(agentAddress),
      paymentRouter
        .getQuote(agentAddress, "voice_generation", 1000)
        .catch(() => null),
    ]);

    // The in-memory store exposes only balance; other fields stay 0 for now.
    // When wired to AgentRegistry on Base, these become durable on-chain reads.
    const balance = {
      usdcBalance: balanceWei.toString(),
      usdcLocked: "0",
      totalSpent: "0",
      lastTopUp: null as string | null,
    };

    return NextResponse.json({
      success: true,
      data: {
        agentAddress,
        creditsEnabled: devCreditsEnabled(),
        custody: devCreditsEnabled() ? "ephemeral_dev_memory" : "disabled",
        balance,
        balanceFormatted: formatUSDC(balanceWei),
        balanceWei: balanceWei.toString(),
        // convenience for the dashboard — mirrors GET /api/agents/vocalize shape
        quote: quote
          ? {
              currentTier: quote.currentTier,
              discountPercent: quote.discountPercent,
              unitCost: quote.unitCost.toString(),
              sampleCost: quote.estimatedCost.toString(),
              availableMethods: quote.availableMethods,
              recommendedMethod: quote.recommendedMethod,
            }
          : null,
        transactions: [] as never[],
      },
    });
  } catch (e) {
    console.error("[credits] GET failed:", e);
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : "Failed to read balance" },
      { status: 500 }
    );
  }
}
