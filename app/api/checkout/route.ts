import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function POST() {
  const secret = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!secret || !priceId) return NextResponse.json({ error: "Membership checkout is not configured" }, { status: 503 });

  try {
    const userId = await getSessionUserId();
    if (!userId || !ObjectId.isValid(userId)) return NextResponse.json({ error: "Sign in before starting checkout." }, { status: 401 });
    const db = await getDatabase();
    const user = await db.collection("users").findOne({ _id: new ObjectId(userId) }, { projection: { email: 1 } });
    if (!user) return NextResponse.json({ error: "Account not found" }, { status: 401 });

    const stripe = new Stripe(secret);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      client_reference_id: userId,
      subscription_data: { metadata: { userId } },
      success_url: `${baseUrl}/?checkout=success`,
      cancel_url: `${baseUrl}/?checkout=cancelled`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Stripe checkout could not be created", error);
    return NextResponse.json({ error: "Checkout is temporarily unavailable" }, { status: 502 });
  }
}