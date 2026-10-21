import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSession, createSession, getSessionUserId } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  name: z.string().trim().min(1).max(80).optional(),
  action: z.enum(["sign-in", "sign-up"]),
});

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId || !ObjectId.isValid(userId)) return NextResponse.json({ user: null });
  try {
    const db = await getDatabase();
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(userId) },
      { projection: { email: 1, name: 1, favorites: 1, favoriteTeam: 1 } },
    );
    return NextResponse.json({ user: user ? { id: user._id.toString(), email: user.email, name: user.name, favorites: user.favorites ?? [], favoriteTeam: user.favoriteTeam ?? null } : null });
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function POST(request: NextRequest) {
  const parsed = credentialsSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password (10 characters minimum)." }, { status: 400 });

  try {
    const db = await getDatabase();
    const users = db.collection("users");
    const email = parsed.data.email.toLowerCase();
    if (parsed.data.action === "sign-up") {
      await users.createIndex({ email: 1 }, { unique: true });
      const existing = await users.findOne({ email }, { projection: { _id: 1 } });
      if (existing) return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const result = await users.insertOne({
        email,
        name: parsed.data.name ?? email.split("@")[0],
        passwordHash,
        favorites: [],
        favoriteTeam: null,
        createdAt: new Date(),
      });
      await createSession(result.insertedId.toString());
      return NextResponse.json({ user: { id: result.insertedId.toString(), email, name: parsed.data.name ?? email.split("@")[0], favorites: [], favoriteTeam: null } }, { status: 201 });
    }

    const user = await users.findOne({ email });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    await createSession(user._id.toString());
    return NextResponse.json({ user: { id: user._id.toString(), email, name: user.name, favorites: user.favorites ?? [], favoriteTeam: user.favoriteTeam ?? null } });
  } catch (error) {
    console.error("Account request failed", error);
    return NextResponse.json({ error: "Account service is not available. Check the database configuration." }, { status: 503 });
  }
}

export async function DELETE() {
  await clearSession();
  return NextResponse.json({ ok: true });
}