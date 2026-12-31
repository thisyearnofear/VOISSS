import { NextResponse } from "next/server";

/** Mission submissions are retired; contributor listings start at /sell. */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Mission submissions are retired",
      replacement: "Contributors should use /sell; agents should use /api/agents/vocalize.",
    },
    { status: 410 },
  );
}
