import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { TEAMS } from "@/lib/sports";

const preferencesSchema = z.object({
  favoriteTeam: z.string().nullable(),
  favorites: z.array(z.string()).max(40),
}).refine((value) => {
  const allowed = new Set(TEAMS.map((team) => team.abbreviation));
  return (!value.favoriteTeam || allowed.has(value.favoriteTeam as (typeof TEAMS)[number]["abbreviation"])) && value.favorites.every((team) => allowed.has(team as (typeof TEAMS)[number]["abbreviation"]));
});

export async function PATCH(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId || !ObjectId.isValid(userId)) return NextResponse.json({ error: "Sign in to save your teams." }, { status: 401 });
  const parsed = preferencesSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid team preferences" }, { status: 400 });

  try {
    const db = await getDatabase();
    await db.collection("users").updateOne({ _id: new ObjectId(userId) }, { $set: parsed.data });
    return NextResponse.json(parsed.data);
  } catch {
    return NextResponse.json({ error: "Unable to save team preferences" }, { status: 503 });
  }
}