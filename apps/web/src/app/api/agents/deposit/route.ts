/**
 * POST /api/agents/deposit — ephemeral prepaid-credit top-up for local development
 *
 * This endpoint never moves USDC. It exists only when VOISSS_ENABLE_DEV_CREDITS=true
 * so local payment routing can be tested without a wallet. Production agents should
 * pay per request with payer-signed x402. A durable
 * prepaid-credit ledger must be implemented before card/crypto credit top-ups are
 * offered again.
 *
 * Body: { agentAddress: 0x..., amount: string }  // amount = USDC base units (6 decimals)
 */

import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { formatUSDC } from "@voisss/shared";
import { createVocalizePaymentRouter, devCreditsEnabled } from "@/lib/payment-router";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paymentRouter = createVocalizePaymentRouter();

export async function POST(req: NextRequest) {
  if (!devCreditsEnabled()) {
    return NextResponse.json(
      {
        success: false,
        error: "Ephemeral credit deposits are disabled",
        replacement: "Use payer-signed x402 payment for /api/agents/vocalize. Prepaid credits need a durable ledger before they can be sold or topped up safely.",
      },
      { status: 410 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const agentAddress = String((body.agentAddress as string) ?? "");
  const amountRaw = String((body.amount as string) ?? "");

  if (!isAddress(agentAddress)) {
    return NextResponse.json({ success: false, error: "agentAddress must be 0x + 40 hex" }, { status: 400 });
  }
  let amount: bigint;
  try {
    amount = BigInt(amountRaw);
  } catch {
    return NextResponse.json({ success: false, error: "amount must be USDC base units as decimal string" }, { status: 400 });
  }
  if (amount <= 0n) {
    return NextResponse.json({ success: false, error: "amount must be > 0" }, { status: 400 });
  }
  if (amount > 10_000_000_000n) {
    return NextResponse.json({ success: false, error: "amount too large for dev deposit (max $10,000)" }, { status: 400 });
  }

  try {
    await paymentRouter.depositCredits(agentAddress, amount);
    const newBalance = await paymentRouter.getCreditBalance(agentAddress);

    return NextResponse.json({
      success: true,
      agentAddress,
      amount: amount.toString(),
      amountFormatted: formatUSDC(amount),
      newBalance: newBalance.toString(),
      newBalanceFormatted: formatUSDC(newBalance),
      devCredit: true,
      note: "Ephemeral development credit only. No USDC moved and no transaction hash exists.",
    });
  } catch (e) {
    console.error("[deposit] failed:", e);
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : "Deposit failed" },
      { status: 500 }
    );
  }
}
