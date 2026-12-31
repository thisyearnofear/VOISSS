import { NextResponse } from "next/server";

const retirement = {
  success: false,
  error: "The ElevenLabs platform-stats tool is retired",
  replacement:
    "Use /api/marketplace/voices and machine-readable license endpoints for focused inventory and rights evidence.",
};

export async function GET() {
  return NextResponse.json(retirement, { status: 410 });
}

export async function HEAD() {
  return new NextResponse(null, { status: 410 });
}
