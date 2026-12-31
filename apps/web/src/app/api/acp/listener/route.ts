import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "ACP_LISTENER_RETIRED",
      message: 'The ACP autonomous-job listener is retired from this serverless web deployment. Long-running job bidding infrastructure is outside the focused voice license-evidence API.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() { return gone(); }
export async function POST() { return gone(); }
