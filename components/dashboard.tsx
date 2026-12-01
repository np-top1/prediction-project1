"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity, ArrowDownRight, ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronRight,
  CircleHelp, Clock3, Heart, LoaderCircle, LogIn, Menu, RefreshCw, Search, Settings2,
  Sparkles, Star, TicketCheck, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import MLBIntelligence from "@/components/mlb-intelligence";
import { LEAGUES, TEAM_COLORS, TEAMS, type Game, type League } from "@/lib/sports";

type User = { id: string; email: string; name: string; favorites: string[]; favoriteTeam: string | null };
type Analysis = { pick: string; winProbability: number; confidence: string; keyFactors: string[]; caveat: string; method: string };

const sampleGames: Game[] = [
  sampleGame("401810201", "NBA", "New York Knicks", "Boston Celtics", "NYK", "BOS", "7:30 PM", "37-15", "33-19", 62, "Madison Square Garden"),
  sampleGame("401810202", "NBA", "Los Angeles Lakers", "Golden State Warriors", "LAL", "GSW", "10:00 PM", "31-21", "29-23", 55, "Chase Center"),
  sampleGame("401810203", "NBA", "Chicago Bulls", "Dallas Mavericks", "CHI", "DAL", "8:00 PM", "24-28", "30-22", 58, "United Center"),
];

function sampleGame(id: string, league: League, awayName: string, homeName: string, awayAbbr: string, homeAbbr: string, time: string, awayRecord: string, homeRecord: string, probability: number, venue: string): Game {
  return {
    id, league, name: `${awayName} at ${homeName}`, shortName: `${awayAbbr} @ ${homeAbbr}`,
    date: new Date().toISOString(), state: "pre", status: time, venue,
    competitors: [
      { id: `${id}-a`, name: awayName, abbreviation: awayAbbr, homeAway: "away", record: awayRecord },
      { id: `${id}-h`, name: homeName, abbreviation: homeAbbr, homeAway: "home", record: homeRecord },
    ],
    prediction: { winnerId: `${id}-h`, winner: homeName, probability, confidence: probability > 60 ? "Moderate" : "Low", factors: ["Home-court edge", "Season record comparison"], method: "baseline" },
  };
}

const leagueNames: Record<League, string> = { NBA: "Basketball", NHL: "Hockey", MLB: "Baseball", NFL: "Football" };
const teamColor = (abbr: string) => TEAM_COLORS[abbr] ?? ["#233b34", "#e9eee9"];

export default function Dashboard() {
  const [today, setToday] = useState("Today");
  const [league, setLeague] = useState<League>("NBA");
  const [games, setGames] = useState<Game[]>(sampleGames);
  const [feed, setFeed] = useState<"sample" | "ESPN">("sample");
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [favoriteTeam, setFavoriteTeam] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [modal, setModal] = useState<"account" | "teams" | "analysis" | null>(null);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountMode, setAccountMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setToday(new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(new Date()));
  }, []);

  async function refreshGames(selectedLeague = league, quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const response = await fetch(`/api/games?league=${selectedLeague}`, { cache: "no-store" });
      if (!response.ok) throw new Error("ESPN feed unavailable");
      const payload = await response.json() as { games: Game[]; updatedAt: string };
      if (payload.games.length) {
        setGames(payload.games);
        setFeed("ESPN");
        setUpdatedAt(new Date(payload.updatedAt));
      } else {
        setGames(selectedLeague === "NBA" ? sampleGames : []);
        setFeed("sample");
        setUpdatedAt(null);
      }
    } catch {
      setGames(selectedLeague === "NBA" ? sampleGames : []);
      setFeed("sample");
      setUpdatedAt(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshGames(league, true);
  }, [league]);

  useEffect(() => {
    const timer = window.setInterval(() => void refreshGames(league, true), 60_000);
    return () => window.clearInterval(timer);
  }, [league]);

  useEffect(() => {
    void fetch("/api/auth").then((response) => response.json()).then((data: { user: User | null }) => {
      if (!data.user) return;
      setUser(data.user);
      setFavoriteTeam(data.user.favoriteTeam);
      setFavorites(data.user.favorites);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const colors = favoriteTeam ? teamColor(favoriteTeam) : teamColor("NYM");
    document.documentElement.style.setProperty("--team-primary", colors[0]);
    document.documentElement.style.setProperty("--team-secondary", colors[1]);
  }, [favoriteTeam]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function saveTeamPreferences(nextFavoriteTeam: string | null, nextFavorites: string[]) {
    setFavoriteTeam(nextFavoriteTeam);
    setFavorites(nextFavorites);
    if (!user) return;
    const response = await fetch("/api/preferences", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favoriteTeam: nextFavoriteTeam, favorites: nextFavorites }),
    });
    if (!response.ok) setNotice("Could not save your team settings.");
  }

  async function toggleFavorite(abbreviation: string) {
    await toggleFavorites([abbreviation]);
  }

  async function toggleFavorites(abbreviations: string[]) {
    let next = [...favorites];
    for (const abbreviation of abbreviations) {
      next = next.includes(abbreviation) ? next.filter((item) => item !== abbreviation) : [...next, abbreviation];
    }
    await saveTeamPreferences(favoriteTeam, next);
    setNotice("Team favorites updated");
  }

  async function submitAccount(formData: FormData) {
    setAccountBusy(true);
    setAccountError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: accountMode, name: formData.get("name"), email: formData.get("email"), password: formData.get("password") }),
      });
      const payload = await response.json() as { user?: User; error?: string };
      if (!response.ok || !payload.user) throw new Error(payload.error ?? "Could not sign in.");
      setUser(payload.user);
      setFavoriteTeam(payload.user.favoriteTeam);
      setFavorites(payload.user.favorites);
      setModal(null);
      setNotice(`Welcome${payload.user.name ? `, ${payload.user.name}` : " back"}.`);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Account service unavailable.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth", { method: "DELETE" });
    setUser(null);
    setFavoriteTeam(null);
    setFavorites([]);
    setMenuOpen(false);
    setNotice("Signed out");
  }

  async function askForAnalysis(game: Game) {
    setSelectedGame(game);
    setAnalysis(null);
    setAnalysisError("");
    setAnalysisLoading(true);
    setModal("analysis");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          league: game.league, game: game.name, status: game.status,
          teams: game.competitors.map((team) => ({ name: team.name, homeAway: team.homeAway, record: team.record, recentRecord: team.recentRecord, starter: team.starter, latestNews: team.latestNews ?? [] })),
          scores: game.competitors.map((team) => team.score),
          baseline: { winner: game.prediction.winner, probability: game.prediction.probability, factors: game.prediction.factors },
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Analysis unavailable");
      setAnalysis(payload as Analysis);
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "AI analysis unavailable");
    } finally {
      setAnalysisLoading(false);
    }
  }

  async function startCheckout() {
    const response = await fetch("/api/checkout", { method: "POST" });
    const payload = await response.json() as { url?: string; error?: string };
    if (payload.url) window.location.assign(payload.url);
    else setNotice(payload.error ?? "Checkout unavailable");
    setMenuOpen(false);
  }

  const visibleGames = games.filter((game) => !search || `${game.name} ${game.shortName}`.toLowerCase().includes(search.toLowerCase()));
  const liveGames = visibleGames.filter((game) => game.state === "in");
  const currentGames = visibleGames.filter((game) => game.state !== "post");
  const completedGames = visibleGames.filter((game) => game.state === "post");
  const favoriteTeams = TEAMS.filter((team) => favorites.includes(team.abbreviation));
  const featuredGame = currentGames[0];

  return (
    <div className="app-shell min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[226px] flex-col border-r border-line bg-[#fbfbf7] px-5 py-6 lg:flex">
        <a href="#board" className="mb-10 flex items-center gap-2.5 no-underline">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-ink text-white"><Activity size={19} strokeWidth={2.4} /></span>
          <span className="font-display text-[19px] font-bold tracking-[-.6px] text-ink">fieldnotes<span className="text-[var(--team-primary)]">.</span></span>
        </a>
        <div className="mb-3 px-2 text-[10px] font-bold uppercase tracking-[1.5px] text-muted">Workspace</div>
        <a href="#board" className="mb-1 flex h-10 items-center gap-3 rounded-md bg-[#edf0e9] px-3 text-sm font-semibold text-ink"><Activity size={16} />Game board</a>
        <button onClick={() => setModal("teams")} className="mb-1 flex h-10 items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted transition hover:bg-paper hover:text-ink"><Heart size={16} />My teams<span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] text-muted">{favorites.length}</span></button>
        <button onClick={() => setNotice("Model notes are coming soon.")} className="mb-8 flex h-10 items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted transition hover:bg-paper hover:text-ink"><Sparkles size={16} />Model notes</button>
        <div className="mb-3 flex items-center justify-between px-2 text-[10px] font-bold uppercase tracking-[1.5px] text-muted"><span>Leagues</span><Settings2 size={13} /></div>
        <div className="space-y-1">
          {LEAGUES.map((item) => <button key={item} onClick={() => setLeague(item)} className={`flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm transition ${league === item ? "font-semibold text-ink" : "text-muted hover:bg-paper hover:text-ink"}`}><LeagueMark league={item} />{leagueNames[item]}{league === item && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--team-primary)]" />}</button>)}
        </div>
        <div className="mt-auto rounded-md border border-line bg-white p-3.5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold"><span className={`h-2 w-2 rounded-full ${feed === "ESPN" ? "bg-emerald-500" : "bg-amber-500"}`} />{feed === "ESPN" ? "ESPN feed connected" : "Preview mode"}</div>
          <div className="text-[11px] leading-relaxed text-muted">{feed === "ESPN" ? "Scores refresh every minute." : "Live scores connect when ESPN is available."}</div>
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-line pt-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e6eae2] text-[11px] font-bold text-ink">{user?.name?.slice(0, 1).toUpperCase() ?? "G"}</div>
          <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{user?.name ?? "Guest scout"}</div><div className="text-[10px] text-muted">{user ? "Member" : "Your own scoreboard"}</div></div>
          <button title={user ? "Account menu" : "Sign in"} onClick={() => user ? setMenuOpen(!menuOpen) : setModal("account")} className="p-1 text-muted hover:text-ink">{user ? <ChevronDown size={15} /> : <LogIn size={15} />}</button>
          {menuOpen && <div className="absolute bottom-[74px] left-5 z-30 w-[185px] rounded-md border border-line bg-white p-1.5 shadow-soft"><button onClick={() => { setModal("teams"); setMenuOpen(false); }} className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs hover:bg-paper"><Heart size={14} />Favorite teams</button><button onClick={() => void startCheckout()} className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs hover:bg-paper"><TicketCheck size={14} />Membership</button><button onClick={() => void signOut()} className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-red-600 hover:bg-red-50"><LogIn size={14} />Sign out</button></div>}
        </div>
      </aside>

      <main id="board" className="mx-auto min-h-screen max-w-[1600px] px-4 pb-12 pt-4 sm:px-7 lg:ml-[226px] lg:px-10 lg:pt-7 xl:px-12">
        <header className="mb-8 flex items-center justify-between gap-4 border-b border-line pb-4 lg:mb-10 lg:pb-5">
          <div className="flex items-center gap-3 lg:hidden"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-ink text-white"><Activity size={19} /></span><span className="font-display text-lg font-bold">fieldnotes<span className="text-[var(--team-primary)]">.</span></span></div>
          <div className="hidden items-center gap-2 text-xs text-muted lg:flex"><CalendarDays size={15} />{today}<span className="mx-1 text-line">/</span><span className="font-semibold text-ink">{leagueNames[league]}</span></div>
          <div className="ml-auto flex items-center gap-2">
            {showSearch && <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a matchup" className="h-10 w-36 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-ink/40 sm:w-48" />}
            <Button variant="ghost" iconOnly title="Search matchups" onClick={() => { setShowSearch(!showSearch); setSearch(""); }}><Search size={17} /></Button>
            <Button variant="outline" iconOnly title="Refresh scores" onClick={() => void refreshGames()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></Button>
            <Button variant="outline" className="hidden sm:inline-flex" onClick={() => user ? setModal("teams") : setModal("account")}>{user ? <Heart size={15} /> : <LogIn size={15} />}{user ? "My teams" : "Sign in"}</Button>
          </div>
        </header>

        <section className="fade-up mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end lg:mb-9">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.8px] text-muted"><span className="h-1.5 w-1.5 rounded-full bg-[var(--team-primary)]" />THE DAILY BOARD</div><h1 className="font-display text-[34px] font-bold leading-none tracking-[-1.4px] sm:text-[42px]">Read the game<span className="text-[var(--team-primary)]">.</span></h1><p className="mt-3 max-w-lg text-sm leading-6 text-muted">A sharper look at what’s happening, and what might happen next.</p></div>
          <div className="flex items-center gap-2 self-start rounded-md border border-line bg-white px-3 py-2 sm:self-auto"><span className={`h-2 w-2 rounded-full ${feed === "ESPN" ? "animate-pulse bg-emerald-500" : "bg-amber-500"}`} /><span className="text-xs font-semibold">{feed === "ESPN" ? "Live data" : "Sample board"}</span><span className="hidden text-[11px] text-muted sm:inline">{updatedAt ? `Updated ${updatedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "ESPN on refresh"}</span></div>
        </section>

        <div className="scrollbar-hide mb-7 flex overflow-x-auto border-b border-line">
          {LEAGUES.map((item) => <button key={item} onClick={() => { setLeague(item); setSearch(""); }} className={`relative flex min-w-[88px] items-center justify-center gap-2 px-4 py-3 text-sm transition ${league === item ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}><LeagueMark league={item} />{item}{league === item && <span className="absolute inset-x-4 -bottom-px h-[2px] bg-[var(--team-primary)]" />}</button>)}
          <span className="ml-auto hidden items-center gap-1 pb-3 text-[11px] text-muted sm:flex"><CircleHelp size={13} /> Predictions are estimates</span>
        </div>

        {league === "MLB" && <MLBIntelligence />}

        <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_310px]">
          <section className="min-w-0">
            <div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2"><h2 className="font-display text-lg font-bold">{liveGames.length ? "In progress" : "Today's matchups"}</h2><span className="rounded bg-[#e9ece5] px-2 py-0.5 text-[10px] font-bold text-muted">{currentGames.length}</span></div><button onClick={() => void refreshGames()} className="flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"><RefreshCw size={13} className={loading ? "animate-spin" : ""} />Update</button></div>

            {featuredGame ? <FeaturedGame game={featuredGame} onAnalyze={() => void askForAnalysis(featuredGame)} onFavorite={(teams) => void toggleFavorites(teams)} favorites={favorites} /> : <div className="flex min-h-52 flex-col items-center justify-center rounded-md border border-dashed border-line bg-white/60 text-center"><div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#eef0eb] text-muted"><Clock3 size={19} /></div><div className="font-display text-lg font-bold">{completedGames.length ? "No more games today" : "No games on the board"}</div><p className="mt-1 text-sm text-muted">{completedGames.length ? "Today's matchups have wrapped up." : `There are no ${league} matchups available right now.`}</p><button onClick={() => void refreshGames()} className="mt-4 text-xs font-bold text-[var(--team-primary)]">Check again</button></div>}

            {currentGames.length > 1 && <div className="mt-7"><div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">More on the slate</h2><span className="text-xs text-muted">{currentGames.length - 1} matchups</span></div><div className="overflow-hidden rounded-md border border-line bg-white">{currentGames.slice(1).map((game) => <GameRow key={game.id} game={game} onAnalyze={() => void askForAnalysis(game)} onFavorite={(team) => void toggleFavorite(team)} favorites={favorites} />)}</div></div>}

            {completedGames.length > 0 && <div className="mt-7"><div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Final scores</h2><span className="text-xs text-muted">{completedGames.length} completed</span></div><div className="overflow-hidden rounded-md border border-line bg-white">{completedGames.map((game) => <FinalGameRow key={game.id} game={game} />)}</div></div>}

            {favoriteTeams.length > 0 && <div className="mt-7"><div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Your teams</h2><button onClick={() => setModal("teams")} className="text-xs font-semibold text-muted hover:text-ink">Manage</button></div><div className="flex flex-wrap gap-2">{favoriteTeams.map((team) => <button key={team.abbreviation} onClick={() => setSearch(team.abbreviation)} className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold hover:border-ink/30"><TeamBadge abbreviation={team.abbreviation} /><span>{team.name}</span><span className="text-muted">{team.league}</span></button>)}</div></div>}
          </section>

          <aside className="space-y-5">
            <div className="rounded-md border border-line bg-white p-5">
              <div className="mb-5 flex items-center justify-between"><div><div className="text-[10px] font-bold uppercase tracking-[1.5px] text-muted">The read</div><h2 className="mt-1 font-display text-lg font-bold">Model snapshot</h2></div><span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#fff1eb] text-[var(--team-primary)]"><Sparkles size={16} /></span></div>
              <div className="grid grid-cols-2 gap-3"><Stat label="Games tracked" value={String(currentGames.length).padStart(2, "0")} /><Stat label="Avg. confidence" value={`${currentGames.length ? Math.round(currentGames.reduce((sum, game) => sum + game.prediction.probability, 0) / currentGames.length) : 0}%`} /></div>
              <div className="my-5 h-px bg-line" /><div className="mb-3 flex items-center gap-2 text-xs font-semibold"><span className="h-1.5 w-1.5 rounded-full bg-[var(--team-primary)]" />What shapes a pick</div>
              <div className="space-y-3">{[{ label: "Season win-rate gap", value: "40% weight" }, { label: "Last-five form gap", value: "20% when available" }, { label: "Home venue", value: "+3.5 points" }].map((item) => <div key={item.label} className="flex items-center justify-between text-[11px]"><span className="text-muted">{item.label}</span><span className="font-semibold text-ink">{item.value}</span></div>)}</div>
              <p className="mt-5 text-[11px] leading-relaxed text-muted">Baseline estimates use available team records, recent results, and venue. AI analysis only considers facts supplied for each matchup.</p>
            </div>

            <div className="relative overflow-hidden rounded-md bg-ink p-5 text-white"><div className="absolute -right-9 -top-10 h-32 w-32 rounded-full border border-white/10" /><div className="absolute -right-3 -top-4 h-20 w-20 rounded-full border border-white/10" /><div className="relative"><div className="mb-4 flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-[#ff8b66]"><Star size={16} /></div><div className="text-[10px] font-bold uppercase tracking-[1.5px] text-white/55">A better read starts here</div><h3 className="mt-2 max-w-[220px] font-display text-xl font-bold leading-tight">Follow the teams you care about.</h3><p className="mt-2 text-xs leading-5 text-white/65">Build a personal board with your colors and favorites.</p><button onClick={() => user ? setModal("teams") : setModal("account")} className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#ff9a78] hover:text-white">{user ? "Set up your teams" : "Create your account"}<ChevronRight size={14} /></button></div></div>

            <div className="flex items-start gap-2 px-1 text-[10px] leading-relaxed text-muted"><CircleHelp size={13} className="mt-0.5 shrink-0" />Predictions are statistical estimates for information only, not guarantees. Team news and starting lineups may not be available in the feed.</div>
          </aside>
        </div>
      </main>

      {notice && <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-soft">{notice}</div>}
      {modal === "account" && <Modal title={accountMode === "sign-in" ? "Welcome back" : "Make it yours"} onClose={() => { setModal(null); setAccountError(""); }}><p className="mb-5 text-sm leading-5 text-muted">{accountMode === "sign-in" ? "Sign in to keep your teams and colors close." : "Create an account to save your favorite teams."}</p><form action={(data) => void submitAccount(data)} className="space-y-3">{accountMode === "sign-up" && <label className="block text-xs font-semibold">Name<input name="name" required autoComplete="name" className="mt-1.5 h-10 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-ink/40" placeholder="How should we call you?" /></label>}<label className="block text-xs font-semibold">Email<input name="email" required type="email" autoComplete="email" className="mt-1.5 h-10 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-ink/40" placeholder="you@example.com" /></label><label className="block text-xs font-semibold">Password<input name="password" required type="password" minLength={10} autoComplete={accountMode === "sign-in" ? "current-password" : "new-password"} className="mt-1.5 h-10 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-ink/40" placeholder="At least 10 characters" /></label>{accountError && <p role="alert" className="text-xs text-red-600">{accountError}</p>}<Button className="w-full" disabled={accountBusy}>{accountBusy ? <LoaderCircle size={16} className="animate-spin" /> : null}{accountMode === "sign-in" ? "Sign in" : "Create account"}</Button></form><button onClick={() => { setAccountMode(accountMode === "sign-in" ? "sign-up" : "sign-in"); setAccountError(""); }} className="mt-4 w-full text-center text-xs text-muted hover:text-ink">{accountMode === "sign-in" ? "New here? Create an account" : "Already have an account? Sign in"}</button></Modal>}
      {modal === "teams" && <Modal title="Your teams" onClose={() => setModal(null)}><p className="mb-4 text-sm leading-5 text-muted">Pick your color team and keep the ones you follow close.</p>{!user && <button onClick={() => setModal("account")} className="mb-4 flex w-full items-center justify-between rounded-md border border-[#ffd9ca] bg-[#fff7f3] p-3 text-left text-xs text-[#9a442d]">Sign in to sync favorites across devices<ChevronRight size={15} /></button>}<div className="max-h-[48vh] space-y-1 overflow-auto pr-1">{TEAMS.map((team) => <div key={team.abbreviation} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-paper"><TeamBadge abbreviation={team.abbreviation} /><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{team.name}</div><div className="text-[10px] text-muted">{team.league}</div></div><button title={favoriteTeam === team.abbreviation ? "Current theme team" : "Use team colors"} onClick={() => void saveTeamPreferences(team.abbreviation, favorites)} className={`rounded p-2 ${favoriteTeam === team.abbreviation ? "text-[var(--team-primary)]" : "text-muted hover:text-ink"}`}><span className="sr-only">Use {team.name} colors</span>{favoriteTeam === team.abbreviation ? <Check size={16} /> : <span className="text-[10px] font-bold">COLOR</span>}</button><button title={favorites.includes(team.abbreviation) ? "Remove from favorites" : "Add to favorites"} onClick={() => void toggleFavorite(team.abbreviation)} className={`rounded p-2 ${favorites.includes(team.abbreviation) ? "text-[var(--team-primary)]" : "text-muted hover:text-ink"}`}><Heart size={16} fill={favorites.includes(team.abbreviation) ? "currentColor" : "none"} /></button></div>)}</div><div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[10px] text-muted"><span>Set theme with the color chip. Heart to follow.</span><span>{user ? "Sync on" : "Local preview"}</span></div></Modal>}
      {modal === "analysis" && selectedGame && <Modal title="The matchup read" onClose={() => setModal(null)}><div className="mb-4 flex items-center justify-between rounded-md bg-paper p-3"><div><div className="text-[10px] font-bold uppercase tracking-wide text-muted">{selectedGame.league} / {selectedGame.status}</div><div className="mt-1 text-sm font-semibold">{selectedGame.shortName}</div></div><Sparkles size={18} className="text-[var(--team-primary)]" /></div>{analysisLoading ? <div className="flex items-center gap-2 py-5 text-sm text-muted"><LoaderCircle size={17} className="animate-spin" />Building a structured analysis…</div> : analysis ? <div className="space-y-4"><div className="flex items-end justify-between"><div><div className="text-[10px] font-bold uppercase tracking-wide text-muted">AI lean</div><div className="mt-1 font-display text-lg font-bold">{analysis.pick}</div></div><div className="text-right"><div className="font-display text-2xl font-bold">{analysis.winProbability}%</div><div className="text-[10px] text-muted">{analysis.confidence} confidence</div></div></div><div className="h-px bg-line"/><div><div className="mb-2 text-xs font-semibold">Key factors</div><ul className="space-y-2">{analysis.keyFactors.map((factor) => <li key={factor} className="flex gap-2 text-xs leading-5 text-muted"><Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />{factor}</li>)}</ul></div><div className="rounded-md bg-[#fff7f3] p-3 text-xs leading-5 text-[#85513f]"><span className="font-semibold">Context: </span>{analysis.caveat}</div><div className="text-[10px] text-muted">Structured OpenRouter response · estimates, not guarantees</div></div> : <div role="alert" className="rounded-md border border-line bg-paper p-3 text-sm leading-5 text-muted">{analysisError}<p className="mt-2 text-xs">The baseline pick remains available. Add an OpenRouter API key to enable this layer.</p></div>}<div className="mt-5 border-t border-line pt-4"><div className="text-[10px] font-bold uppercase tracking-wide text-muted">Baseline factors</div><div className="mt-2 flex flex-wrap gap-1.5">{selectedGame.prediction.factors.map((factor) => <span key={factor} className="rounded bg-paper px-2 py-1 text-[10px] text-muted">{factor}</span>)}</div></div></Modal>}
    </div>
  );
}

function FeaturedGame({ game, favorites, onAnalyze, onFavorite }: { game: Game; favorites: string[]; onAnalyze: () => void; onFavorite: (teams: string[]) => void }) {
  const away = game.competitors.find((team) => team.homeAway === "away") ?? game.competitors[0];
  const home = game.competitors.find((team) => team.homeAway === "home") ?? game.competitors[1];
  const inProgress = game.state === "in";
  return <article className="fade-up-delay overflow-hidden rounded-md border border-line bg-white shadow-soft">
    <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5"><div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.2px] text-muted"><LeagueMark league={game.league} />{game.league}<span className="text-line">/</span>{game.venue ?? "Game preview"}</div><div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${inProgress ? "text-red-600" : "text-muted"}`}>{inProgress ? <><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />Live</> : <><Clock3 size={12} />{game.status}</>}</div></div>
    <div className="grid gap-3 px-4 py-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:px-7 sm:py-7">
      <TeamBlock team={away} favorite={favorites.includes(away?.abbreviation ?? "")} onFavorite={() => away && onFavorite([away.abbreviation])} />
      <div className="flex items-center justify-center gap-3 py-1 text-[10px] font-bold tracking-[1.5px] text-[#a5aaa3] sm:flex-col sm:gap-2"><span className="h-px w-10 bg-line sm:hidden" />{inProgress ? <span className="text-red-600">{game.clock ?? `Q${game.period ?? ""}`}</span> : "VS"}<span className="h-px w-10 bg-line sm:hidden" /></div>
      <TeamBlock team={home} favorite={favorites.includes(home?.abbreviation ?? "")} onFavorite={() => home && onFavorite([home.abbreviation])} />
    </div>
    <div className="mx-4 h-px bg-line sm:mx-5" />
    <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5"><div className="flex items-center gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#fff1eb] text-[var(--team-primary)]"><Activity size={17} /></div><div className="min-w-0"><div className="text-[10px] font-bold uppercase tracking-wide text-muted">Model lean</div><div className="mt-0.5 truncate text-sm font-semibold">{game.prediction.winner} <span className="font-normal text-muted">to win</span></div></div><div className="ml-auto hidden min-w-24 sm:block"><div className="mb-1 flex justify-between text-[10px]"><span className="font-bold">{game.prediction.probability}%</span><span className="text-muted">{game.prediction.confidence}</span></div><div className="h-1.5 rounded-full bg-[#eceee8]"><div className="h-full rounded-full bg-[var(--team-primary)]" style={{ width: `${game.prediction.probability}%` }} /></div></div></div><div className="flex items-center gap-2"><Button variant="outline" onClick={onAnalyze}><Sparkles size={14} />AI analysis</Button><button title="Add teams to favorites" onClick={() => onFavorite([away?.abbreviation, home?.abbreviation].filter((team): team is string => Boolean(team)))} className="flex h-10 w-10 items-center justify-center rounded-md border border-line text-muted transition hover:border-[var(--team-primary)] hover:text-[var(--team-primary)]"><Heart size={16} /></button></div></div>
  </article>;
}

function TeamBlock({ team, favorite, onFavorite }: { team?: Game["competitors"][number]; favorite: boolean; onFavorite: () => void }) {
  if (!team) return null;
  return <div className={`flex min-w-0 items-center gap-3 ${team.homeAway === "home" ? "sm:flex-row-reverse sm:text-right" : ""}`}><TeamBadge abbreviation={team.abbreviation} logo={team.logo} large /><div className="min-w-0 flex-1"><div className="truncate font-display text-base font-bold sm:text-lg">{team.name}</div><div className="mt-1 truncate text-[11px] text-muted">{team.record ?? (team.homeAway === "home" ? "Home" : "Away")}<span className="mx-1.5 text-line">/</span>{team.homeAway}</div>{team.starter && <div className="mt-1 truncate text-[10px] text-muted">Probable: {team.starter}</div>}</div><div className={`flex items-center gap-2 ${team.homeAway === "home" ? "sm:flex-row-reverse" : ""}`}><div className="font-display text-[27px] font-bold tabular-nums sm:text-[32px]">{team.score ?? "—"}</div><button onClick={onFavorite} title={favorite ? "Remove favorite" : "Follow team"} className={`rounded p-1 sm:hidden ${favorite ? "text-[var(--team-primary)]" : "text-muted"}`}><Heart size={14} fill={favorite ? "currentColor" : "none"} /></button></div></div>;
}

function GameRow({ game, favorites, onAnalyze, onFavorite }: { game: Game; favorites: string[]; onAnalyze: () => void; onFavorite: (team: string) => void }) {
  const away = game.competitors.find((team) => team.homeAway === "away") ?? game.competitors[0];
  const home = game.competitors.find((team) => team.homeAway === "home") ?? game.competitors[1];
  return <div className="grid grid-cols-[minmax(0,1fr)_90px_100px] items-center gap-2 border-b border-line px-3 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_100px_155px_90px] sm:px-4"><div className="min-w-0"><div className="flex items-center gap-2"><TeamBadge abbreviation={away?.abbreviation ?? ""} logo={away?.logo} /><span className="truncate text-xs font-semibold">{away?.name}</span><span className="ml-auto text-xs font-bold tabular-nums">{away?.score ?? "—"}</span></div><div className="mt-2 flex items-center gap-2"><TeamBadge abbreviation={home?.abbreviation ?? ""} logo={home?.logo} /><span className="truncate text-xs font-semibold">{home?.name}</span><span className="ml-auto text-xs font-bold tabular-nums">{home?.score ?? "—"}</span></div></div><div className="text-center"><div className="text-[10px] text-muted">{game.state === "in" ? `LIVE ${game.clock ?? ""}` : "TIP-OFF"}</div><div className="mt-1 text-[11px] font-semibold">{game.status}</div></div><div className="hidden sm:block"><div className="text-[9px] font-bold uppercase tracking-wide text-muted">Lean</div><div className="mt-1 truncate text-[11px] font-semibold">{game.prediction.winner} <span className="text-muted">{game.prediction.probability}%</span></div></div><div className="flex justify-end gap-1"><button title={`Follow ${away?.name}`} onClick={() => away && onFavorite(away.abbreviation)} className={`hidden h-8 w-8 items-center justify-center rounded hover:bg-paper sm:flex ${favorites.includes(away?.abbreviation ?? "") ? "text-[var(--team-primary)]" : "text-muted"}`}><Heart size={14} fill={favorites.includes(away?.abbreviation ?? "") ? "currentColor" : "none"} /></button><button title="Get AI analysis" onClick={onAnalyze} className="flex h-8 items-center justify-center gap-1 rounded border border-line px-2 text-[10px] font-semibold hover:bg-paper"><Sparkles size={12} />Read</button></div></div>;
}

function FinalGameRow({ game }: { game: Game }) {
  const away = game.competitors.find((team) => team.homeAway === "away") ?? game.competitors[0];
  const home = game.competitors.find((team) => team.homeAway === "home") ?? game.competitors[1];
  return <div className="grid grid-cols-[minmax(0,1fr)_72px] items-center gap-3 border-b border-line px-3 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_100px] sm:px-4"><div className="min-w-0"><div className="flex items-center gap-2"><TeamBadge abbreviation={away?.abbreviation ?? ""} logo={away?.logo} /><span className={`truncate text-xs ${away?.winner ? "font-bold text-ink" : "font-medium text-muted"}`}>{away?.name}</span><span className={`ml-auto text-xs tabular-nums ${away?.winner ? "font-bold text-ink" : "text-muted"}`}>{away?.score ?? "—"}</span></div><div className="mt-2 flex items-center gap-2"><TeamBadge abbreviation={home?.abbreviation ?? ""} logo={home?.logo} /><span className={`truncate text-xs ${home?.winner ? "font-bold text-ink" : "font-medium text-muted"}`}>{home?.name}</span><span className={`ml-auto text-xs tabular-nums ${home?.winner ? "font-bold text-ink" : "text-muted"}`}>{home?.score ?? "—"}</span></div></div><div className="text-right"><div className="text-[10px] font-bold uppercase tracking-wide text-muted">Final</div><div className="mt-1 truncate text-[10px] text-muted">{game.status}</div></div></div>;
}

function TeamBadge({ abbreviation, logo, large = false }: { abbreviation: string; logo?: string; large?: boolean }) {
  const colors = teamColor(abbreviation);
  return logo ? <img src={logo} alt={`${abbreviation} logo`} className={`${large ? "h-12 w-12 sm:h-14 sm:w-14" : "h-6 w-6"} shrink-0 object-contain`} /> : <span className={`flex shrink-0 items-center justify-center rounded-full font-display font-bold ${large ? "h-12 w-12 text-xs sm:h-14 sm:w-14 sm:text-sm" : "h-6 w-6 text-[8px]"}`} style={{ backgroundColor: colors[0], color: colors[1] }}>{abbreviation.slice(0, 3)}</span>;
}

function LeagueMark({ league }: { league: League }) {
  const mark = league === "NBA" ? <Activity size={15} /> : league === "NHL" ? <ArrowDownRight size={15} /> : league === "MLB" ? <ArrowUpRight size={15} /> : <span className="font-display text-[11px] font-bold">NFL</span>;
  return <span className="flex h-5 w-5 items-center justify-center text-[var(--team-primary)]">{mark}</span>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md bg-paper p-3"><div className="font-display text-[22px] font-bold">{value}</div><div className="mt-1 text-[10px] text-muted">{label}</div></div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-ink/35 backdrop-blur-[2px]" /><Dialog.Content aria-describedby={undefined} className="fade-up fixed inset-x-0 bottom-0 z-50 max-h-[90vh] w-full overflow-y-auto rounded-t-lg border border-line bg-white p-5 shadow-soft sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:max-w-[440px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-md sm:p-6"><div className="mb-1 flex items-center justify-between"><Dialog.Title className="font-display text-xl font-bold">{title}</Dialog.Title><Dialog.Close aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-paper hover:text-ink"><X size={17} /></Dialog.Close></div>{children}</Dialog.Content></Dialog.Portal></Dialog.Root>;
}