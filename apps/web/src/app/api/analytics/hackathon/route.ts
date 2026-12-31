import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "HACKATHON_ANALYTICS_RETIRED",
      message: 'Hackathon analytics are retired. The process-memory activity feed was not durable production analytics and exposed unnecessary operational detail.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() { return gone(); }
