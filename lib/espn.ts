import { archiveCompletedGames } from "@/lib/mongodb";
import { calculatePrediction, LEAGUE_PATHS, type Game, type League } from "@/lib/sports";

type ESPNEvent = {
  id: string;
  name: string;
  shortName: string;
  date: string;
  competitions?: Array<{
    venue?: { fullName?: string };
    broadcasts?: Array<{ names?: string[] }>;
    competitors?: Array<{
      id: string;
      team: { displayName: string; abbreviation: string; logo?: string; color?: string };
      homeAway: "home" | "away";
      score?: string;
      winner?: boolean;
      records?: Array<{ type?: string; summary: string }>;
      probables?: Array<{ athlete?: { displayName?: string; fullName?: string } }>;
    }>;
    odds?: Array<{ details?: string }>;
  }>;
  status?: {
    clock?: number;
    period?: number;
    type?: { name?: string; description?: string; state?: string; completed?: boolean };
  };
};

type ESPNArticle = {
  headline: string;
  published?: string;
  categories?: Array<{ type?: string; teamId?: number; description?: string }>;
};

type ESPNTeamSchedule = {
  events?: Array<{
    date: string;
    competitions?: Array<{
      status?: { type?: { completed?: boolean } };
      competitors?: Array<{ id: string; winner?: boolean }>;
    }>;
  }>;
};

export async function getScoreboard(league: League, date?: string): Promise<Game[]> {
  const [sport, competition] = LEAGUE_PATHS[league];
  const url = new URL(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${competition}/scoreboard`);
  if (date) url.searchParams.set("dates", date);

  const response = await fetch(url, { next: { revalidate: 45 } });
  if (!response.ok) throw new Error(`ESPN scoreboard returned ${response.status}`);
  const payload = await response.json() as { events?: ESPNEvent[] };
  const games = (payload.events ?? []).map((event) => normalizeEvent(event, league));
  const [news, recentRecords] = await Promise.all([
    getLeagueNews(league),
    getRecentRecords(league, games),
  ]);
  for (const game of games) {
    for (const team of game.competitors) {
      team.latestNews = news
        .filter((article) => article.categories?.some((category) => category.type === "team" && String(category.teamId) === team.id))
        .slice(0, 3)
        .map((article) => article.headline);
      team.recentRecord = recentRecords.get(team.id);
    }
    game.prediction = calculatePrediction(game.competitors);
  }

  try {
    await archiveCompletedGames(games.filter((game) => game.state === "post"));
  } catch (error) {
    console.error("Unable to archive completed ESPN games", error);
  }

  return games;
}

async function getLeagueNews(league: League): Promise<ESPNArticle[]> {
  const [sport, competition] = LEAGUE_PATHS[league];
  try {
    const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${competition}/news?limit=50`, { next: { revalidate: 600 } });
    if (!response.ok) return [];
    const payload = await response.json() as { articles?: ESPNArticle[] };
    return payload.articles ?? [];
  } catch {
    return [];
  }
}

async function getRecentRecords(league: League, games: Game[]) {
  const teamIds = [...new Set(games.flatMap((game) => game.competitors.map((team) => team.id)))];
  const [sport, competition] = LEAGUE_PATHS[league];
  const season = new Date().getFullYear() + (league === "NBA" || league === "NHL" ? 1 : 0);
  const records = await Promise.all(teamIds.map(async (teamId) => {
    try {
      const response = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/${sport}/${competition}/teams/${teamId}/schedule?season=${season}`,
        { next: { revalidate: 900 } },
      );
      if (!response.ok) return [teamId, undefined] as const;
      const schedule = await response.json() as ESPNTeamSchedule;
      const mostRecentGameTime = Math.min(...games.flatMap((game) =>
        game.competitors.some((team) => team.id === teamId) ? [Date.parse(game.date)] : [],
      ));
      const previousGames = (schedule.events ?? [])
        .filter((event) => Date.parse(event.date) < mostRecentGameTime && event.competitions?.[0]?.status?.type?.completed)
        .sort((first, second) => Date.parse(second.date) - Date.parse(first.date))
        .slice(0, 5);
      if (previousGames.length === 0) return [teamId, undefined] as const;
      const wins = previousGames.filter((event) => event.competitions?.[0]?.competitors?.find((team) => team.id === teamId)?.winner).length;
      return [teamId, `${wins}-${previousGames.length - wins}`] as const;
    } catch {
      return [teamId, undefined] as const;
    }
  }));
  return new Map(records);
}

function normalizeEvent(event: ESPNEvent, league: League): Game {
  const competition = event.competitions?.[0];
  const competitors = (competition?.competitors ?? []).map((competitor) => ({
    id: competitor.id,
    name: competitor.team.displayName,
    abbreviation: competitor.team.abbreviation,
    logo: competitor.team.logo,
    color: competitor.team.color ? `#${competitor.team.color}` : undefined,
    score: competitor.score,
    homeAway: competitor.homeAway,
    record: competitor.records?.find((record) => record.type === "total")?.summary ?? competitor.records?.[0]?.summary,
    starter: competitor.probables?.[0]?.athlete?.displayName ?? competitor.probables?.[0]?.athlete?.fullName,
    winner: competitor.winner,
  })).sort((first, second) => first.homeAway === "away" ? -1 : second.homeAway === "away" ? 1 : 0) as Game["competitors"];
  const status = event.status?.type;

  return {
    id: event.id,
    league,
    name: event.name,
    shortName: event.shortName,
    date: event.date,
    state: status?.state === "in" ? "in" : status?.completed ? "post" : "pre",
    status: status?.description ?? "Scheduled",
    period: event.status?.period,
    clock: event.status?.clock ? `${Math.floor(event.status.clock / 60)}:${String(event.status.clock % 60).padStart(2, "0")}` : undefined,
    venue: competition?.venue?.fullName,
    broadcast: competition?.broadcasts?.flatMap((broadcast) => broadcast.names ?? []).slice(0, 2).join(" / "),
    competitors,
    prediction: calculatePrediction(competitors),
    odds: competition?.odds?.[0]?.details,
  };
}