import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const status = {
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "0.1.0",
    services: {
      payment: {
        status: process.env.X402_PAY_TO_ADDRESS ? "configured" : "not_configured",
        message: process.env.X402_PAY_TO_ADDRESS
          ? `Payments routed to ${process.env.X402_PAY_TO_ADDRESS.slice(0, 6)}...`
          : "X402_PAY_TO_ADDRESS not set. Paid x402 generation is unavailable.",
      },
      ai: {
        elevenlabs: process.env.ELEVENLABS_API_KEY ? "configured" : "not_configured",
      },
      ipfs: {
        pinata: process.env.PINATA_API_KEY && process.env.PINATA_API_SECRET ? "configured" : "not_configured",
        requiredForPaidGeneration: true,
        failureBehavior: "Paid generation returns 503 before x402 settlement when durable storage fails; process-local temporary audio fallback is retired.",
      },
      licenseReceipts: {
        durableStore: process.env.DATABASE_URL ? "postgres_configured" : "d1_or_memory",
        note: "In Workers, D1 is binding-based; without D1/Postgres receipts are explicitly ephemeral memory artifacts.",
      },
      arkiv: {
        configured: !!(process.env.ARKIV_PRIVATE_KEY),
        accessKeyConfigured: !!(process.env.ARKIV_ACCESS_KEY),
        network: "rabdi-testnet",
        chainId: 7794095,
        initialLifetimeDays: 182.5,
        renewable: true,
        status: "experimental contributor insight/human-likeness assessment evidence layer",
      },
    },
  };

  return NextResponse.json(status, { status: 200 });
}