// Everything the app remembers is saved here, on this PC only.
export type RatingEntry = { id: string; date: string; rating: number };

export type RoundEntry = {
  id: string;
  date: string;
  map: string;
  round: number;
  side: "CT" | "T";
  won: boolean;
  tags: string[];
  note: string;
  // Filled in only for rounds logged live from CS2.
  matchId?: string;
  kills?: number;
  died?: boolean;
  diedAt?: number; // seconds into the round
};

export type MatchEntry = {
  id: string;
  date: string;
  map: string;
  mine: number;
  theirs: number;
  kills: number;
  deaths: number;
  assists: number;
  finished: boolean;
};

// Pages pass a function, so a round logged live at the same moment is never overwritten.
export type Update = (change: (d: AppData) => AppData) => void;

export type AppData = {
  startRating: number;
  goal: number;
  mainMap: string;
  role: string;
  ratings: RatingEntry[];
  rounds: RoundEntry[];
  matches: MatchEntry[];
};

export const MAPS = ["Mirage", "Dust II", "Inferno", "Ancient", "Anubis", "Nuke", "Train"];
export const ROLES = ["Rifler", "Entry fragger", "AWPer", "Support", "Lurker"];
export const TAGS = ["Died first", "No trade", "Bad peek", "Utility mistake", "Economy mistake", "Poor comms", "Good trade", "Good utility"];
export const GOOD_TAGS = ["Good trade", "Good utility"];

const KEY = "cs2coach.v1";

const defaults: AppData = {
  startRating: 21000,
  goal: 22000,
  mainMap: "Mirage",
  role: "Rifler",
  ratings: [],
  rounds: [],
  matches: []
};

export function loadData(): AppData {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return defaults;
    const data = { ...defaults, ...JSON.parse(raw) };
    if (!Array.isArray(data.ratings) || !Array.isArray(data.rounds) || !Array.isArray(data.matches)) throw new Error("bad data");
    return data;
  } catch {
    // Keep a copy of unreadable data so it is not lost when new data is saved.
    try { if (raw) localStorage.setItem(`${KEY}.backup`, raw); } catch { /* storage unavailable */ }
    return defaults;
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const formatNumber = (n: number) => n.toLocaleString("en-US");
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const signed = (n: number) => `${n > 0 ? "+" : ""}${formatNumber(n)}`;

export function ratingSummary(data: AppData) {
  const list = data.ratings;
  const start = list.length ? list[0].rating : data.startRating;
  const current = list.length ? list[list.length - 1].rating : data.startRating;
  const previous = list.length > 1 ? list[list.length - 2].rating : current;
  const peak = list.length ? Math.max(...list.map(r => r.rating)) : current;
  const progress = current >= data.goal ? 100
    : Math.max(0, Math.min(100, ((current - start) / Math.max(1, data.goal - start)) * 100));
  return { start, current, peak, progress, lastChange: current - previous, totalChange: current - start, toGo: Math.max(0, data.goal - current) };
}

export function topMistakes(rounds: RoundEntry[]) {
  const recent = rounds.slice(-50);
  return TAGS.filter(t => !GOOD_TAGS.includes(t))
    .map(tag => ({ tag, count: recent.filter(r => r.tags.includes(tag)).length }))
    .filter(t => t.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}
