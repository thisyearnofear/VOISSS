import { NextRequest } from "next/server";
import { createInsightWithCertificate, arkivIdempotencyCache, getArkivExplorerUrl, getArkivTxExplorerUrl } from "@/lib/arkiv-service";
import { requireAuth } from "@/lib/auth";
import { getIdentifier, getRateLimitHeaders, rateLimiters } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const { insight, cert, ownerAddress } = body;

    if (!insight || !cert || !ownerAddress) {
      return Response.json(
        {
          success: false,
          error: "Missing insight, cert, or ownerAddress",
        },
        { status: 400 }
      );
    }

    let user;
    try {
      user = requireAuth(req);
    } catch {
      return Response.json(
        { success: false, error: "Please sign in before archiving analysis evidence" },
        { status: 401 }
      );
    }

    if (user.address.toLowerCase() !== String(ownerAddress).toLowerCase()) {
      return Response.json(
        { success: false, error: "Authenticated wallet does not match ownerAddress" },
        { status: 403 }
      );
    }

    const rateLimitResult = await rateLimiters.standard.check(`${user.address.toLowerCase()}:${getIdentifier(req)}`);
    if (!rateLimitResult.success) {
      return Response.json(
        { success: false, error: "Rate limit exceeded" },
        { status: 429, headers: getRateLimitHeaders(rateLimitResult) }
      );
    }

    // Check idempotency key to prevent duplicate entity creation
    const idempotencyKey = req.headers.get('Idempotency-Key');
    if (idempotencyKey) {
      const cached = arkivIdempotencyCache.get(`${user.address.toLowerCase()}:${idempotencyKey}`);
      if (cached) {
        return Response.json({
          success: true,
          cached: true,
          ...cached.result,
        });
      }
    }

    const result = await createInsightWithCertificate(insight, cert, ownerAddress);

    const responseBody = {
      success: true,
      insightEntityKey: result.insightEntityKey,
      certEntityKey: result.certEntityKey,
      txHash: result.txHash,
      insightExplorerUrl: getArkivExplorerUrl(result.insightEntityKey),
      certExplorerUrl: getArkivExplorerUrl(result.certEntityKey),
      txExplorerUrl: getArkivTxExplorerUrl(result.txHash),
    };

    // Cache for idempotency
    if (idempotencyKey) {
      arkivIdempotencyCache.set(`${user.address.toLowerCase()}:${idempotencyKey}`, responseBody);
    }

    return Response.json(responseBody);
  } catch (error) {
    console.error("Arkiv batch save error:", error);
    return Response.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to batch save to Arkiv",
      },
      { status: 500 }
    );
  }
}
