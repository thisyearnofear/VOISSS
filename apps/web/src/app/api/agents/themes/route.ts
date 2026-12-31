import { NextResponse } from "next/server";

/** Missions/themes are retired from the focused contributor/licensing product. */
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error: "Agent themes are retired",
      replacement: "Use /api/marketplace/voices and /api/agents/vocalize.",
    },
    { status: 410 },
  );
}
