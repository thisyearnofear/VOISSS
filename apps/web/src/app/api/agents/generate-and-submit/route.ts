import { NextResponse } from "next/server";

/** Missions/themes are retired; use paid generation plus license evidence. */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Generate-and-submit missions are retired",
      replacement: "Use /api/agents/vocalize for generation and inspect the returned license manifest/receipt.",
    },
    { status: 410 },
  );
}
