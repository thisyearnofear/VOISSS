import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, type Address } from "viem";
import { base } from "viem/chains";
import { VoiceLicenseMarketABI } from "@/contracts/VoiceLicenseMarketABI";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const marketAddress = process.env.NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS as Address | undefined;
const rpcUrl =
  process.env.BASE_RPC_URL ||
  process.env.NEXT_PUBLIC_BASE_RPC_URL ||
  "https://mainnet.base.org";

const client = createPublicClient({
  chain: base,
  transport: http(rpcUrl),
});

function normalizeContractVoiceId(voiceId: string | null): string | null {
  if (!voiceId) return null;
  const normalized = voiceId.replace(/^voice_/, "");
  return /^\d+$/.test(normalized) ? normalized : null;
}

function retiredX402Response(req: NextRequest): NextResponse {
  const replacement = `${req.nextUrl.origin}/api/marketplace/license/prepare`;
  const response = NextResponse.json(
    {
      success: false,
      error: "x402 license activation was retired",
      replacement,
      reason:
        "A plain x402 transfer cannot invoke VoiceLicenseMarket.purchaseLicense or make the payer the licensee. License purchases now execute directly against the Base contract; use the replacement endpoint to prepare exact approval and purchase transactions.",
    },
    { status: 410 },
  );
  response.headers.set("Link", `<${replacement}>; rel="successor-version"`);
  return response;
}

/**
 * POST /api/marketplace/license
 *
 * Retired. The previous implementation treated an x402 transfer as license
 * activation even though the transfer did not invoke VoiceLicenseMarket and
 * did not create an independently verifiable license. Agents should prepare
 * and execute the real contract transactions instead.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  return retiredX402Response(req);
}

/**
 * GET /api/marketplace/license?licenseeAddress=0x...&voiceId=123
 *
 * Read the caller's license for one voice from the live contract. The market
 * contract does not support enumerating every license for an address, so
 * voiceId is required rather than returning a misleading empty list.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url);
    const licenseeAddress = searchParams.get("licenseeAddress");
    const contractVoiceId = normalizeContractVoiceId(searchParams.get("voiceId"));

    if (!licenseeAddress || !/^0x[a-fA-F0-9]{40}$/.test(licenseeAddress)) {
      return NextResponse.json(
        { success: false, error: "Valid licenseeAddress required (0x + 40 hex)" },
        { status: 400 },
      );
    }

    if (!contractVoiceId) {
      return NextResponse.json(
        {
          success: false,
          error: "voiceId is required because VoiceLicenseMarket cannot enumerate licenses by licensee",
          example: "/api/marketplace/license?licenseeAddress=0x...&voiceId=123",
        },
        { status: 400 },
      );
    }

    if (!marketAddress) {
      return NextResponse.json(
        { success: false, error: "VoiceLicenseMarket contract is not configured" },
        { status: 503 },
      );
    }

    const voiceId = BigInt(contractVoiceId);
    const licensee = licenseeAddress as Address;
    const hasActiveLicense = await client.readContract({
      address: marketAddress,
      abi: VoiceLicenseMarketABI,
      functionName: "hasActiveLicense",
      args: [voiceId, licensee],
    });

    if (!hasActiveLicense) {
      return NextResponse.json({
        success: true,
        data: {
          licenseeAddress,
          voiceId: contractVoiceId,
          license: null,
          total: 0,
        },
      });
    }

    const licenseId = await client.readContract({
      address: marketAddress,
      abi: VoiceLicenseMarketABI,
      functionName: "getUserLicense",
      args: [voiceId, licensee],
    });

    const license = await client.readContract({
      address: marketAddress,
      abi: VoiceLicenseMarketABI,
      functionName: "getLicense",
      args: [licenseId],
    }) as {
      licensee: Address;
      voiceId: bigint;
      isExclusive: boolean;
      purchasedAt: bigint;
      usageCount: bigint;
      isActive: boolean;
    };

    return NextResponse.json({
      success: true,
      data: {
        licenseeAddress,
        voiceId: contractVoiceId,
        license: {
          licenseId: licenseId.toString(),
          licensee: license.licensee,
          voiceId: license.voiceId.toString(),
          licenseType: license.isExclusive ? "exclusive" : "non-exclusive",
          purchasedAt: Number(license.purchasedAt) * 1000,
          usageCount: license.usageCount.toString(),
          isActive: license.isActive,
          chainId: base.id,
          contractAddress: marketAddress,
        },
        total: 1,
      },
    });
  } catch (error) {
    console.error("Get license error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to read license from VoiceLicenseMarket" },
      { status: 500 },
    );
  }
}
