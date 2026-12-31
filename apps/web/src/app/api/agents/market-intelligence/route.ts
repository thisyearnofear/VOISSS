import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "MARKET_INTELLIGENCE_RETIRED",
      message: 'Market-intelligence report generation is retired. This scraping/report surface was outside the focused voice licensing and license-evidence API.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() { return gone(); }
export async function POST() { return gone(); }
