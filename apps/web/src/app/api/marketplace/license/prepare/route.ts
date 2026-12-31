import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encodeFunctionData, type Address } from "viem";
import { base } from "viem/chains";
import { USDC_ADDRESS } from "@voisss/shared";
import { VoiceLicenseMarketABI } from "@/contracts/VoiceLicenseMarketABI";
import { getMarketplaceListings } from "@/lib/marketplace-indexer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PrepareLicenseSchema = z.object({
  voiceId: z.string().min(1),
  licenseeAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address"),
  licenseType: z.enum(["exclusive", "non-exclusive"]).optional(),
});

const erc20UsdcAbi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

function normalizeContractVoiceId(voiceId: string): string | null {
  const normalized = voiceId.replace(/^voice_/, "");
  return /^\d+$/.test(normalized) ? normalized : null;
}

/**
 * POST /api/marketplace/license/prepare
 *
 * Prepare the exact wallet transactions for a contributor license purchase.
 * VOISSS deliberately does not activate licenses off-chain: the signer that
 * executes `purchaseLicense` becomes the on-chain licensee, USDC is split by
 * VoiceLicenseMarket, and the resulting license can be independently verified.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const input = PrepareLicenseSchema.parse(body);
    const marketAddress = process.env.NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS as Address | undefined;

    if (!marketAddress) {
      return NextResponse.json(
        { success: false, error: "VoiceLicenseMarket contract is not configured" },
        { status: 503 },
      );
    }

    const contractVoiceId = normalizeContractVoiceId(input.voiceId);
    if (!contractVoiceId) {
      return NextResponse.json(
        {
          success: false,
          error: "Only numeric on-chain contributor voice IDs can be licensed through VoiceLicenseMarket",
        },
        { status: 400 },
      );
    }

    const listings = await getMarketplaceListings({});
    const listing = listings.find((voice) => voice.contractVoiceId === contractVoiceId);
    if (!listing || listing.status !== "approved") {
      return NextResponse.json(
        { success: false, error: "Voice is not actively listed for licensing" },
        { status: 404 },
      );
    }

    if (input.licenseType && input.licenseType !== listing.licenseType) {
      return NextResponse.json(
        {
          success: false,
          error: `This listing is ${listing.licenseType}; licenseType cannot be chosen independently at purchase time`,
          data: { licenseType: listing.licenseType },
        },
        { status: 409 },
      );
    }

    if (
      listing.contributorAddress &&
      listing.contributorAddress.toLowerCase() === input.licenseeAddress.toLowerCase()
    ) {
      return NextResponse.json(
        { success: false, error: "Contributors cannot license their own voice" },
        { status: 409 },
      );
    }

    if (!/^\d+$/.test(listing.price) || BigInt(listing.price) <= 0n) {
      return NextResponse.json(
        { success: false, error: "Listing does not have a valid positive USDC price" },
        { status: 409 },
      );
    }

    const voiceId = BigInt(contractVoiceId);
    const price = BigInt(listing.price);
    const usdcAddress = USDC_ADDRESS.base as Address;

    const approveData = encodeFunctionData({
      abi: erc20UsdcAbi,
      functionName: "approve",
      args: [marketAddress, price],
    });
    const purchaseData = encodeFunctionData({
      abi: VoiceLicenseMarketABI,
      functionName: "purchaseLicense",
      args: [voiceId],
    });

    return NextResponse.json({
      success: true,
      data: {
        status: "ready_for_wallet_execution",
        voiceId: listing.id,
        contractVoiceId,
        licenseType: listing.licenseType,
        licenseeAddress: input.licenseeAddress,
        contributorAddress: listing.contributorAddress,
        priceUsdcAtomic: price.toString(),
        chainId: base.id,
        marketAddress,
        usdcAddress,
        licenseManifestUrl: `/api/licenses/manifest?voiceId=${encodeURIComponent(contractVoiceId)}`,
        transactions: [
          {
            step: "approve_usdc",
            to: usdcAddress,
            data: approveData,
            value: "0",
            note: "Exact-amount approval. Skip only if the existing allowance already covers priceUsdcAtomic.",
          },
          {
            step: "purchase_license",
            to: marketAddress,
            data: purchaseData,
            value: "0",
            note: "Execute from licenseeAddress. The transaction signer becomes the on-chain licensee.",
          },
        ],
        rightsNote:
          "The license manifest describes the rights evidence currently attached to the listing. Marketplace execution proves payment and license state; it does not by itself prove contributor consent beyond the listing metadata.",
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: `Validation error: ${error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(", ")}`,
        },
        { status: 400 },
      );
    }
    console.error("License preparation error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to prepare license purchase" },
      { status: 500 },
    );
  }
}
