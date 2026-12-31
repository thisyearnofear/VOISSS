import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "TOKEN_GATING_RETIRED",
      message: 'PapaJams token checks are retired. Creator-token gating is outside the focused voice license-evidence product.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() { return gone(); }
