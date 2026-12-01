import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const predictionSchema = z.object({
  predictions: z.array(z.object({
    topic: z.enum(["signings", "labor", "season", "awards", "other"]),
    title: z.string().min(1).max(120),
    likelihood: z.number().int().min(0).max(100),
    stance: z.enum(["Likely", "Possible", "Unlikely", "Too early"]),
    horizon: z.string().min(1).max(80),
    rationale: z.string().min(1).max(500),
    evidence: z.array(z.string().min(1).max(200)).min(1).max(3),
  })).max(5),
});

type Snapshot = {
  transactions: Array<{
    id: string;
    date: string;
    player: string;
    team: string;
    type: string;
    description: string;
  }>;
  articles: Array<{
    headline: string;
    summary: string;
    published: string;
    url: string;
  }>;
  windowStart: string;
  updatedAt: string;
  warnings: string[];
};

type MLBTransaction = {
  id?: number | string;
  date?: string;
  person?: { fullName?: string };
  player?: { fullName?: string };
  fromTeam?: { name?: string };
  toTeam?: { name?: string };
  typeDesc?: string;
  description?: string;
};

type ESPNArticle = {
  headline?: string;
  description?: string;
  published?: string;
  links?: { web?: { href?: string } };
};

function isSigning(transaction: Snapshot["transactions"][number]) {
  return /sign|contract|free agent|minor league|extend/i.test(
    `${transaction.type} ${transaction.description}`,
  );
}

async function getSnapshot(): Promise<Snapshot> {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  const date = (value: Date) => value.toISOString().slice(0, 10);
  const windowStart = date(start);
  const endDate = date(end);

  const [transactionsResult, newsResult] = await Promise.allSettled([
    fetch(
      `https://statsapi.mlb.com/api/v1/transactions?sportId=1&startDate=${windowStart}&endDate=${endDate}`,
      { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) },
    ).then(async (response) => {
      if (!response.ok) throw new Error(`MLB Stats API returned ${response.status}`);
      const payload = await response.json() as { transactions?: MLBTransaction[] };
      return (payload.transactions ?? []).map((transaction) => ({
        id: String(transaction.id ?? `${transaction.date}-${transaction.description}`),
        date: transaction.date ?? "",
        player: transaction.person?.fullName ?? transaction.player?.fullName ?? "Player not listed",
        team: transaction.toTeam?.name ?? transaction.fromTeam?.name ?? "Team not listed",
        type: transaction.typeDesc ?? "Roster move",
        description: transaction.description ?? transaction.typeDesc ?? "Transaction details unavailable",
      })).sort((first, second) => second.date.localeCompare(first.date)).slice(0, 40);
    }),
    fetch(
      "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/news?limit=30",
      { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) },
    ).then(async (response) => {
      if (!response.ok) throw new Error(`ESPN news returned ${response.status}`);
      const payload = await response.json() as { articles?: ESPNArticle[] };
      return (payload.articles ?? []).flatMap((article) => {
        if (!article.headline) return [];
        return [{
          headline: article.headline,
          summary: article.description ?? "",
          published: article.published ?? "",
          url: article.links?.web?.href ?? "",
        }];
      }).slice(0, 15);
    }),
  ]);

  const warnings: string[] = [];
  const transactions = transactionsResult.status === "fulfilled" ? transactionsResult.value : [];
  const articles = newsResult.status === "fulfilled" ? newsResult.value : [];
  if (transactionsResult.status === "rejected") {
    console.error("MLB transactions feed failed", transactionsResult.reason);
    warnings.push("The official MLB transactions feed is temporarily unavailable.");
  }
  if (newsResult.status === "rejected") {
    console.error("ESPN MLB news feed failed", newsResult.reason);
    warnings.push("The ESPN baseball news feed is temporarily unavailable.");
  }
  if (transactionsResult.status === "rejected" && newsResult.status === "rejected") {
    throw new Error("MLB source feeds are unavailable");
  }

  return { transactions, articles, windowStart, updatedAt: new Date().toISOString(), warnings };
}

export async function GET() {
  try {
    const snapshot = await getSnapshot();
    return NextResponse.json({
      ...snapshot,
      signings: snapshot.transactions.filter(isSigning),
      sources: [
        { name: "Official MLB Stats API", url: "https://statsapi.mlb.com/" },
        { name: "ESPN MLB news", url: "https://www.espn.com/mlb/" },
      ],
    });
  } catch (error) {
    console.error("MLB intelligence request failed", error);
    return NextResponse.json({ error: "MLB data is temporarily unavailable. Try refreshing shortly." }, { status: 502 });
  }
}

export async function POST() {
  const modalUrl = process.env.MODAL_MLB_PREDICTIONS_URL;
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  if (!modalUrl && !openRouterKey) {
    return NextResponse.json(
      { error: "Forecasting is not configured. Set MODAL_MLB_PREDICTIONS_URL or OPENROUTER_API_KEY." },
      { status: 503 },
    );
  }

  try {
    const snapshot = await getSnapshot();
    const provider = modalUrl ? "modal" : "openrouter";
    const response = modalUrl
      ? await fetch(modalUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.MODAL_API_KEY ? { Authorization: `Bearer ${process.env.MODAL_API_KEY}` } : {}),
        },
        body: JSON.stringify({ snapshot }),
        signal: AbortSignal.timeout(30_000),
      })
      : await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
          "X-Title": "Fieldnotes MLB Intelligence",
        },
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.3-70b-instruct:free",
          temperature: 0.2,
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "mlb_outlook",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["predictions"],
                properties: {
                  predictions: {
                    type: "array",
                    minItems: 0,
                    maxItems: 5,
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["topic", "title", "likelihood", "stance", "horizon", "rationale", "evidence"],
                      properties: {
                        topic: { type: "string", enum: ["signings", "labor", "season", "awards", "other"] },
                        title: { type: "string" },
                        likelihood: { type: "integer", minimum: 0, maximum: 100 },
                        stance: { type: "string", enum: ["Likely", "Possible", "Unlikely", "Too early"] },
                        horizon: { type: "string" },
                        rationale: { type: "string" },
                        evidence: { type: "array", minItems: 1, maxItems: 3, items: { type: "string" } },
                      },
                    },
                  },
                },
              },
            },
          },
          messages: [
            {
              role: "system",
              content: "You are a cautious MLB forecasting analyst. Use only the supplied official transactions and ESPN headlines/summaries. Return zero to five clearly probabilistic outlooks, including labor/lockout, free-agent/signing, season and awards outlooks only when the supplied evidence supports them. Each evidence item must exactly match a supplied transaction description, article headline, or article summary. Distinguish reported facts from inference; never state an unreported signing or labor decision as fact. If evidence is thin or conflicting, omit that outlook rather than inventing support. Likelihood is an estimate, not a calibrated guarantee or betting advice.",
            },
            { role: "user", content: JSON.stringify(snapshot) },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });

    if (!response.ok) throw new Error(`${provider} forecast service returned ${response.status}`);
    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      predictions?: unknown;
    };
    const modelResult = modalUrl
      ? payload
      : JSON.parse(payload.choices?.[0]?.message?.content ?? "null");
    const validated = predictionSchema.safeParse(modelResult);
    if (!validated.success) {
      console.error("MLB forecast response did not match the required schema", validated.error.flatten());
      return NextResponse.json({ error: "The forecast service returned an invalid response. Try again shortly." }, { status: 502 });
    }
    const sourceEvidence = new Set([
      ...snapshot.transactions.map((transaction) => transaction.description),
      ...snapshot.articles.flatMap((article) => [article.headline, article.summary]),
    ].map((item) => item.trim().toLocaleLowerCase()).filter(Boolean));
    if (validated.data.predictions.some((prediction) => prediction.evidence.some(
      (item) => !sourceEvidence.has(item.trim().toLocaleLowerCase()),
    ))) {
      console.error("MLB forecast response included evidence not present in the source snapshot");
      return NextResponse.json({ error: "The forecast service returned unsupported evidence. Try again shortly." }, { status: 502 });
    }

    const forecast = {
      ...validated.data,
      provider,
      generatedAt: new Date().toISOString(),
    };
    let storage: "saved" | "not_configured" | "unavailable" = "not_configured";
    if (process.env.MONGODB_URI) {
      try {
        const db = await getDatabase();
        await db.collection("mlbForecasts").insertOne({
          ...forecast,
          snapshot,
          createdAt: new Date(forecast.generatedAt),
        });
        storage = "saved";
      } catch (error) {
        console.error("Unable to persist MLB forecast to MongoDB", error);
        storage = "unavailable";
      }
    }

    return NextResponse.json({ ...forecast, storage });
  } catch (error) {
    console.error("MLB forecasting request failed", error);
    return NextResponse.json({ error: "The forecast service is temporarily unavailable. Try again shortly." }, { status: 502 });
  }
}
