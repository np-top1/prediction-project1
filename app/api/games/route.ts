import { NextRequest, NextResponse } from "next/server";
import { getScoreboard } from "@/lib/espn";
import { LEAGUES, type League } from "@/lib/sports";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const league = request.nextUrl.searchParams.get("league") ?? "NBA";
  if (!LEAGUES.includes(league as League)) {
    return NextResponse.json({ error: "Unsupported league" }, { status: 400 });
  }

  try {
    const games = await getScoreboard(league as League, request.nextUrl.searchParams.get("date") ?? undefined);
    return NextResponse.json({ games, source: "ESPN", updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error("ESPN scoreboard request failed", error);
    return NextResponse.json({ error: "Live scoreboard is temporarily unavailable" }, { status: 502 });
  }
}