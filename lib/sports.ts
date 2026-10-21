export const LEAGUES = ["NBA", "NHL", "MLB", "NFL"] as const;
export type League = (typeof LEAGUES)[number];

export type Prediction = {
  winnerId: string;
  winner: string;
  probability: number;
  confidence: "Low" | "Moderate" | "High";
  factors: string[];
  method: "baseline" | "ai";
};

export type Game = {
  id: string;
  league: League;
  name: string;
  shortName: string;
  date: string;
  state: "pre" | "in" | "post";
  status: string;
  period?: number;
  clock?: string;
  venue?: string;
  broadcast?: string;
  competitors: Array<{
    id: string;
    name: string;
    abbreviation: string;
    logo?: string;
    color?: string;
    score?: string;
    homeAway: "home" | "away";
    record?: string;
    recentRecord?: string;
    starter?: string;
    latestNews?: string[];
    winner?: boolean;
  }>;
  prediction: Prediction;
  odds?: string;
};

export const LEAGUE_PATHS: Record<League, [string, string]> = {
  NBA: ["basketball", "nba"],
  NHL: ["hockey", "nhl"],
  MLB: ["baseball", "mlb"],
  NFL: ["football", "nfl"],
};

export const TEAM_COLORS: Record<string, [string, string]> = {
  NYM: ["#ff5910", "#092c5c"],
  NYK: ["#f58426", "#006bb6"],
  NYR: ["#0038a8", "#ce1126"],
  NYJ: ["#125740", "#ffffff"],
  NYG: ["#0b2265", "#a71930"],
  BOS: ["#007a33", "#ffffff"],
  LAL: ["#552583", "#fdb927"],
  GSW: ["#1d428a", "#ffc72c"],
  CHI: ["#ce1141", "#000000"],
  DAL: ["#00538c", "#b8c4ca"],
};

export const TEAMS = [
  { league: "MLB", name: "New York Mets", abbreviation: "NYM" },
  { league: "NBA", name: "New York Knicks", abbreviation: "NYK" },
  { league: "NHL", name: "New York Rangers", abbreviation: "NYR" },
  { league: "NFL", name: "New York Jets", abbreviation: "NYJ" },
  { league: "NFL", name: "New York Giants", abbreviation: "NYG" },
  { league: "NBA", name: "Boston Celtics", abbreviation: "BOS" },
  { league: "NBA", name: "Los Angeles Lakers", abbreviation: "LAL" },
  { league: "NBA", name: "Golden State Warriors", abbreviation: "GSW" },
  { league: "MLB", name: "Chicago Cubs", abbreviation: "CHC" },
  { league: "NFL", name: "Dallas Cowboys", abbreviation: "DAL" },
] as const;

export function calculatePrediction(
  competitors: Game["competitors"],
): Prediction {
  const away = competitors.find((team) => team.homeAway === "away");
  const home = competitors.find((team) => team.homeAway === "home");
  const awayWinRate = recordWinRate(away?.record);
  const homeWinRate = recordWinRate(home?.record);
  const awayRecent = recordWinRate(away?.recentRecord);
  const homeRecent = recordWinRate(home?.recentRecord);
  const hasRecentForm = Boolean(away?.recentRecord && home?.recentRecord);
  const recentEdge = hasRecentForm ? (homeRecent - awayRecent) * 0.2 : 0;
  const homeProbability = Math.max(0.22, Math.min(0.78, 0.5 + (homeWinRate - awayWinRate) * 0.4 + recentEdge + 0.035));
  const isHomeFavorite = homeProbability >= 0.5;
  const favorite = isHomeFavorite ? home : away;
  const probability = Math.round((isHomeFavorite ? homeProbability : 1 - homeProbability) * 100);
  const factors = ["Home-field adjustment", "Season record comparison"];
  if (hasRecentForm) factors.push("Last-five game form");

  return {
    winnerId: favorite?.id ?? "",
    winner: favorite?.name ?? "No lean",
    probability,
    confidence: probability >= 65 ? "High" : probability >= 57 ? "Moderate" : "Low",
    factors,
    method: "baseline",
  };
}

function recordWinRate(record?: string) {
  if (!record) return 0.5;
  const match = record.match(/(\d+)-(\d+)(?:-(\d+))?/);
  if (!match) return 0.5;
  const wins = Number(match[1]);
  const total = wins + Number(match[2]);
  const ties = Number(match[3] ?? 0);
  return total ? (wins + ties / 2) / (total + ties) : 0.5;
}