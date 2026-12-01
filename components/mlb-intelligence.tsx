"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle, ArrowUpRight, Clock3, ExternalLink, LoaderCircle, Newspaper, RefreshCw,
  Sparkles, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type Transaction = {
  id: string;
  date: string;
  player: string;
  team: string;
  type: string;
  description: string;
};

type Article = { headline: string; summary: string; published: string; url: string };
type Prediction = {
  topic: "signings" | "labor" | "season" | "awards" | "other";
  title: string;
  likelihood: number;
  stance: "Likely" | "Possible" | "Unlikely" | "Too early";
  horizon: string;
  rationale: string;
  evidence: string[];
};
type Forecast = { predictions: Prediction[]; provider: string; generatedAt: string; storage: string };
type Snapshot = {
  transactions: Transaction[];
  signings: Transaction[];
  articles: Article[];
  windowStart: string;
  updatedAt: string;
  warnings: string[];
  sources: Array<{ name: string; url: string }>;
};

export default function MLBIntelligence() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [forecasting, setForecasting] = useState(false);
  const [error, setError] = useState("");
  const [forecastError, setForecastError] = useState("");

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/mlb/intelligence", { cache: "no-store" });
      const payload = await response.json() as Snapshot & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not load MLB intelligence.");
      setSnapshot(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load MLB intelligence.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 300_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function generateForecast() {
    setForecasting(true);
    setForecastError("");
    try {
      const response = await fetch("/api/mlb/intelligence", { method: "POST" });
      const payload = await response.json() as Forecast & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not generate an MLB outlook.");
      setForecast(payload);
    } catch (caught) {
      setForecastError(caught instanceof Error ? caught.message : "Could not generate an MLB outlook.");
    } finally {
      setForecasting(false);
    }
  }

  const signings = snapshot?.signings ?? [];
  const laborForecast = forecast?.predictions.find((prediction) => prediction.topic === "labor");
  const signingForecast = forecast?.predictions.find((prediction) => prediction.topic === "signings");
  const otherForecasts = forecast?.predictions.filter((prediction) => prediction !== laborForecast && prediction !== signingForecast) ?? [];

  return (
    <section className="mb-9 overflow-hidden rounded-lg border border-line bg-white shadow-soft" aria-labelledby="mlb-intelligence-title">
      <div className="relative overflow-hidden bg-[#12231e] px-5 py-6 text-white sm:px-7 sm:py-7">
        <div className="absolute -right-10 -top-20 h-56 w-56 rounded-full border border-white/10" />
        <div className="absolute -right-1 -top-11 h-36 w-36 rounded-full border border-white/10" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.7px] text-white/60">
              <span className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-[#ff9a78]"><TrendingUp size={14} /></span>
              Front office / labor / season outlook
            </div>
            <h2 id="mlb-intelligence-title" className="font-display text-2xl font-bold tracking-tight sm:text-[30px]">MLB intelligence desk<span className="text-[#ff8966]">.</span></h2>
            <p className="mt-2 max-w-xl text-xs leading-5 text-white/65 sm:text-sm">Track official roster moves and turn the latest reporting into transparent, evidence-linked outlooks.</p>
          </div>
          <Button onClick={() => void generateForecast()} disabled={forecasting} className="relative shrink-0 bg-[#f26443] text-white hover:bg-[#df5537]">
            {forecasting ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {forecasting ? "Reading the signals" : forecast ? "Update forecasts" : "Generate forecasts"}
          </Button>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {forecastError && <div role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-[#ffd9ca] bg-[#fff7f3] p-3 text-xs leading-5 text-[#9a442d]"><AlertCircle size={15} className="mt-0.5 shrink-0" />{forecastError}</div>}

        <div className="grid gap-3 md:grid-cols-2">
          <ForecastCard
            label="Labor & lockout watch"
            icon={<Clock3 size={15} />}
            prediction={laborForecast}
            hasForecast={Boolean(forecast)}
            pending={forecasting}
          />
          <ForecastCard
            label="Free-agent & signing outlook"
            icon={<ArrowUpRight size={15} />}
            prediction={signingForecast}
            hasForecast={Boolean(forecast)}
            pending={forecasting}
          />
        </div>

        {otherForecasts.length > 0 && (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {otherForecasts.map((prediction) => (
              <ForecastCard key={`${prediction.topic}-${prediction.title}`} label={prediction.topic} prediction={prediction} hasForecast pending={false} />
            ))}
          </div>
        )}

        {forecast && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4 text-[10px] text-muted">
            <span>{forecast.provider === "modal" ? "Modal forecast service" : "OpenRouter forecast"} · generated {formatDateTime(forecast.generatedAt)}</span>
            <span>{forecast.storage === "saved" ? "Snapshot saved to MongoDB" : forecast.storage === "unavailable" ? "MongoDB save failed; forecast still available" : "MongoDB not configured"}</span>
          </div>
        )}

        {snapshot?.warnings.map((warning) => <p key={warning} role="status" className="mt-3 text-xs text-[#9a442d]">{warning}</p>)}
        {error && <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-md border border-line bg-paper p-3 text-xs text-muted"><span>{error}</span><button onClick={() => void refresh()} className="flex shrink-0 items-center gap-1 font-semibold text-ink"><RefreshCw size={13} />Retry</button></div>}

        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2"><ArrowUpRight size={15} className="text-[var(--team-primary)]" /><h3 className="font-display text-sm font-bold">Latest signings & roster moves</h3></div>
              <button onClick={() => void refresh()} disabled={loading} className="flex items-center gap-1 text-[10px] font-semibold text-muted hover:text-ink disabled:opacity-50"><RefreshCw size={12} className={loading ? "animate-spin" : ""} />Refresh</button>
            </div>
            {loading && !snapshot ? <LoadingLine label="Loading official MLB transactions…" /> : signings.length ? (
              <div className="divide-y divide-line rounded-md border border-line">
                {signings.slice(0, 4).map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} />)}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-line bg-paper px-4 py-5 text-xs leading-5 text-muted">
                {snapshot?.warnings.some((warning) => warning.includes("transactions feed")) ? "The official transactions feed could not be reached. Try refreshing for current signing news." : `No signing-related transactions were reported in the last 30 days.${snapshot?.transactions.length ? ` ${snapshot.transactions.length} other official roster moves are available from the MLB feed.` : " Check back when the next official move is recorded."}`}
              </div>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2"><Newspaper size={15} className="text-[var(--team-primary)]" /><h3 className="font-display text-sm font-bold">Around the league</h3></div>
              {snapshot && <span className="text-[10px] text-muted">Updated {formatDateTime(snapshot.updatedAt)}</span>}
            </div>
            {loading && !snapshot ? <LoadingLine label="Loading MLB reporting…" /> : snapshot?.articles.length ? (
              <div className="space-y-2">
                {snapshot.articles.slice(0, 4).map((article) => (
                  <article key={`${article.headline}-${article.published}`} className="rounded-md border border-line px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-semibold leading-5">{article.headline}</h4>
                      {article.url && <a href={article.url} target="_blank" rel="noreferrer" aria-label={`Read: ${article.headline}`} className="mt-0.5 shrink-0 text-muted hover:text-ink"><ExternalLink size={13} /></a>}
                    </div>
                    <div className="mt-1 text-[10px] text-muted">{article.published ? formatDateTime(article.published) : "ESPN MLB"}</div>
                  </article>
                ))}
              </div>
            ) : <div className="rounded-md border border-dashed border-line bg-paper px-4 py-5 text-xs text-muted">No recent headlines are available.</div>}
          </div>
        </div>

        {snapshot && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[10px] text-muted">
            <span>Transactions since {formatDate(snapshot.windowStart)} · Forecasts use available reporting only; estimates are not guarantees.</span>
            <span className="flex gap-3">{snapshot.sources.map((source) => <a key={source.name} href={source.url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2 hover:text-ink">{source.name}</a>)}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function ForecastCard({ label, icon, prediction, hasForecast, pending }: {
  label: string;
  icon?: React.ReactNode;
  prediction?: Prediction;
  hasForecast: boolean;
  pending: boolean;
}) {
  return (
    <article className="rounded-md border border-line bg-[#fbfbf7] p-4">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.1px] text-muted">{icon}{label}</div>
      {prediction ? (
        <>
          <div className="mt-3 flex items-start justify-between gap-3">
            <h3 className="font-display text-sm font-bold leading-5">{prediction.title}</h3>
            <span className={`shrink-0 rounded px-2 py-1 text-[10px] font-bold ${prediction.stance === "Likely" ? "bg-[#e6f2e9] text-[#286344]" : prediction.stance === "Too early" ? "bg-[#eceee8] text-muted" : "bg-[#fff1eb] text-[#9a442d]"}`}>{prediction.stance}</span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e6eae2]"><div className="h-full rounded-full bg-[var(--team-primary)]" style={{ width: `${prediction.likelihood}%` }} /></div>
            <span className="text-xs font-bold tabular-nums">{prediction.likelihood}%</span>
            <span className="text-[10px] text-muted">{prediction.horizon}</span>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-muted">{prediction.rationale}</p>
          <div className="mt-2 flex flex-wrap gap-1">{prediction.evidence.map((item) => <span key={item} className="rounded bg-white px-2 py-1 text-[9px] leading-4 text-muted">{item}</span>)}</div>
        </>
      ) : (
        <div className="mt-3 min-h-[78px]">
          <div className="flex items-center gap-2 font-display text-sm font-semibold">{pending ? <><LoaderCircle size={15} className="animate-spin text-[var(--team-primary)]" />Analyzing current signals…</> : hasForecast ? "No supported outlook yet" : "Forecast not generated"}</div>
          <p className="mt-1.5 text-[11px] leading-5 text-muted">{pending ? "Checking recent MLB transactions and reporting." : hasForecast ? "The model did not return a forecast for this topic." : "Generate an evidence-linked outlook from recent official moves and reporting."}</p>
        </div>
      )}
    </article>
  );
}

function TransactionRow({ transaction }: { transaction: Transaction }) {
  return (
    <div className="flex items-start justify-between gap-3 bg-white px-3 py-2.5 first:rounded-t-md last:rounded-b-md">
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold">{transaction.player}<span className="font-normal text-muted"> · {transaction.team}</span></div>
        <div className="mt-1 text-[10px] leading-4 text-muted">{transaction.description}</div>
      </div>
      <time dateTime={transaction.date} className="shrink-0 text-[10px] text-muted">{formatDate(transaction.date)}</time>
    </div>
  );
}

function LoadingLine({ label }: { label: string }) {
  return <div className="flex items-center gap-2 rounded-md border border-line bg-paper px-3 py-4 text-xs text-muted"><LoaderCircle size={14} className="animate-spin" />{label}</div>;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "Recent" : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "recently" : date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
