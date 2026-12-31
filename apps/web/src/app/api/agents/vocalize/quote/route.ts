import { NextRequest, NextResponse } from "next/server";
import { createVocalizePaymentRouter, devCreditsEnabled } from "@/lib/payment-router";

const paymentRouter = createVocalizePaymentRouter();

/**
 * POST /api/agents/vocalize/quote
 * 
 * Get payment quote for specific quantity
 * Returns actual cost, not scaled from sample
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const { agentAddress, service, quantity } = body;

    if (!agentAddress || !/^0x[a-fA-F0-9]{40}$/.test(agentAddress)) {
      return NextResponse.json({
        success: false,
        error: "Valid agent address required"
      }, { status: 400 });
    }

    if (service !== "voice_generation" || !quantity || quantity <= 0) {
      return NextResponse.json({
        success: false,
        error: "service must be voice_generation and quantity must be a positive character count"
      }, { status: 400 });
    }

    // Get quote for actual quantity
    const quote = await paymentRouter.getQuote(agentAddress, service, quantity);

    return NextResponse.json({
      success: true,
      data: {
        service: quote.service,
        quantity: quote.quantity,
        costUnit: "atomic_usdc",
        pricingMode: devCreditsEnabled() ? "ephemeral_dev_credits_or_x402" : "x402_only",
        baseCost: quote.baseCost.toString(),
        estimatedCost: quote.estimatedCost.toString(),
        unitCost: quote.unitCost?.toString(),
        availableMethods: quote.availableMethods,
        recommendedMethod: quote.recommendedMethod,
        ...(devCreditsEnabled()
          ? { creditsAvailable: quote.creditsAvailable?.toString() }
          : {}),
      }
    });

  } catch (error: unknown) {
    console.error("Get quote error:", error);
    return NextResponse.json({
      success: false,
      error: "Failed to get quote"
    }, { status: 500 });
  }
}
