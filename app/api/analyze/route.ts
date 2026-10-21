import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const requestSchema = z.object({
  league: z.enum(["NBA", "NHL", "MLB", "NFL"]),
  game: z.string().min(1),
  teams: z.array(z.object({
    name: z.string(),
    homeAway: z.enum(["home", "away"]),
    record: z.string().optional(),
    recentRecord: z.string().optional(),
    starter: z.string().optional(),
    latestNews: z.array(z.string()).max(3),
  })).length(2),
  status: z.string(),
  scores: z.array(z.string().optional()).optional(),
  baseline: z.object({ winner: z.string(), probability: z.number().min(50).max(100), factors: z.array(z.string()) }),
});

const analysisSchema = z.object({
  pick: z.string(),
  winProbability: z.number().int().min(50).max(90),
  confidence: z.enum(["Low", "Moderate", "High"]),
  keyFactors: z.array(z.string()).min(2).max(4),
  caveat: z.string(),
});

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI analysis is not configured" }, { status: 503 });

  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid game analysis request" }, { status: 400 });

  const resultSchema = {
    type: "object",
    additionalProperties: false,
    required: ["pick", "winProbability", "confidence", "keyFactors", "caveat"],
    properties: {
      pick: { type: "string" },
      winProbability: { type: "integer", minimum: 50, maximum: 90 },
      confidence: { type: "string", enum: ["Low", "Moderate", "High"] },
      keyFactors: { type: "array", minItems: 2, maxItems: 4, items: { type: "string" } },
      caveat: { type: "string" },
    },
  };

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
        "X-Title": "Fieldnotes Sports",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free",
        temperature: 0.2,
        response_format: { type: "json_schema", json_schema: { name: "sports_analysis", strict: true, schema: resultSchema } },
        messages: [
          { role: "system", content: "You are an evidence-based sports analyst. Only use the supplied facts, including probable starters, team-tagged news headlines, and last-five records when present. Do not invent injuries, starting lineups, weather, or news. If starting lineups or injury status were not supplied, state that limitation in caveat. Treat scores for in-progress games as current state, not final. Return a probabilistic analysis, never a guarantee." },
          { role: "user", content: JSON.stringify(parsed.data) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`OpenRouter returned ${response.status}`);
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    const analysis = analysisSchema.parse(JSON.parse(content));
    return NextResponse.json({ ...analysis, method: "openrouter" });
  } catch (error) {
    console.error("AI analysis request failed", error);
    return NextResponse.json({ error: "AI analysis is temporarily unavailable" }, { status: 502 });
  }
}