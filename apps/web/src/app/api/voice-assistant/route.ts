import { NextResponse } from "next/server";

const retirement = {
  success: false,
  error: "The conversational voice assistant is retired",
  replacement:
    "Use /marketplace, /generate, /sell, /developers, and the focused agent API documented in /api/agents/openapi.json.",
};

export async function GET() {
  return NextResponse.json(retirement, { status: 410 });
}

export async function POST() {
  return NextResponse.json(retirement, { status: 410 });
}
