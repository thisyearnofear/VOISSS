import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function gone() {
  return NextResponse.json(
    {
      error: "Gone",
      code: "BUTLER_MEMORY_RETIRED",
      message: 'Butler memory is retired from the web API. It was an Arkiv experimental personalization surface, not a required part of the focused license-evidence product.',
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() { return gone(); }
export async function POST() { return gone(); }
