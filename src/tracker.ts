// Turns the updates CS2 sends into rounds and matches. No UI and no storage in here.
import { MatchEntry, newId, RoundEntry } from "./storage";

export type Gsi = {
  provider?: { steamid?: string };
  map?: { mode?: string; name?: string; phase?: string; team_ct?: { score?: number }; team_t?: { score?: number } };
  round?: { phase?: string; win_team?: string; bomb?: string };
  player?: {
    steamid?: string;
    team?: string;
    activity?: string;
    state?: { health?: number; armor?: number; money?: number; round_kills?: number };
    match_stats?: { kills?: number; assists?: number; deaths?: number };
  };
};

export type Side = "CT" | "T";

export type Live = {
  status: "menu" | "untracked" | "warmup" | "live" | "ended";
  mode: string;
  map: string;
  matchId: string;
  ct: number;
  t: number;
  side: Side | null;
  phase: string; // freezetime, live or over
  bomb: string;
  health: number;
  armor: number;
  money: number;
  kills: number;
  assists: number;
  deaths: number;
  roundKills: number;
  died: boolean;
  diedAt?: number;
  round: number | null; // the round being played, null once it is logged
  seenSelf: boolean; // your own player was seen this round, so this is not a demo or a spectated game
  liveSince: number | null;
  practice: boolean; // set when the match starts and never changes during it
  continuous: boolean; // no trip to the menu since the match began
};

export const newLive = (): Live => ({
  status: "menu", mode: "", map: "", matchId: "", ct: 0, t: 0, side: null, phase: "", bomb: "",
  health: 100, armor: 0, money: 0, kills: 0, assists: 0, deaths: 0, roundKills: 0, died: false,
  round: null, seenSelf: false, liveSince: null, practice: false, continuous: false
});

export type Change = { round?: RoundEntry; match?: MatchEntry; drop?: string; started?: boolean };

const TRACKED = ["competitive", "premier"];
const NAMES: Record<string, string> = { de_dust2: "Dust II" };
export function mapName(raw: string) {
  const file = raw.split("/").pop() ?? raw; // workshop maps arrive as a path
  if (NAMES[file]) return NAMES[file];
  const name = file.replace(/^[a-z]{2}_/, "").replace(/_/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const score = (l: Live) => (l.side === "T" ? { mine: l.t, theirs: l.ct } : { mine: l.ct, theirs: l.t });

const RESUME_MS = 20 * 60 * 1000;
// The app was restarted mid-match: carry on with the match already in the log.
function resumable(saved: MatchEntry[], map: string, played: number, now: number) {
  const m = saved[saved.length - 1];
  const fresh = m && !m.finished && m.map === map && now - Date.parse(m.date) < RESUME_MS;
  return fresh && m.mine + m.theirs <= played && m.mine + m.theirs > 0 ? m : null;
}

export function track(prev: Live, g: Gsi, now: number, saved: MatchEntry[], practice = false): { live: Live; change: Change } {
  const l: Live = { ...prev };
  const change: Change = {};
  const map = g.map;

  if (!map?.name) {
    l.status = prev.status === "ended" ? "ended" : "menu";
    l.continuous = false;
    l.round = null;
    l.phase = "";
    return { live: l, change };
  }
  l.mode = map.mode ?? "";
  const name = mapName(map.name);
  if (!TRACKED.includes(l.mode)) {
    return { live: { ...l, status: "untracked", map: name, round: null, continuous: false }, change };
  }
  if (map.phase === "warmup") {
    return { live: { ...newLive(), status: "warmup", mode: l.mode, map: name }, change };
  }

  const ct = map.team_ct?.score ?? 0, t = map.team_t?.score ?? 0;
  const played = ct + t;
  const over = map.phase === "gameover";
  const p = g.player;
  const self = !!p?.steamid && p.steamid === g.provider?.steamid && (p.team === "CT" || p.team === "T");

  // A new match: first one, another map, the score went back, or the last one had finished.
  const restarted = played < prev.ct + prev.t;
  const rejoinedAtZero = !prev.continuous && played === 0 && prev.status !== "warmup";
  if (!over && (!prev.matchId || prev.map !== name || restarted || rejoinedAtZero || prev.status === "ended")) {
    // A knife round or restart before the real start is not part of the match.
    if (restarted && prev.status === "live" && prev.continuous && prev.map === name && prev.ct + prev.t === 1 && played === 0) change.drop = prev.matchId;
    const resumed = resumable(saved, name, played, now);
    Object.assign(l, newLive(), { mode: map.mode ?? "", matchId: resumed?.id || newId(), practice: resumed ? !!resumed.practice : practice, continuous: true });
    change.started = true;
  }
  if (!l.matchId) return { live: { ...l, status: "menu" }, change }; // opened on the final scoreboard

  l.continuous = true;
  l.map = name;
  l.ct = ct;
  l.t = t;
  l.status = over ? "ended" : "live";

  const phase = g.round?.phase ?? "";
  const newRound = !over && ((phase === "freezetime" && l.phase !== "freezetime") || (l.round === null && phase === "live" && l.phase !== "live"));
  if (newRound) Object.assign(l, { round: played + 1, seenSelf: false, roundKills: 0, died: false, diedAt: undefined, liveSince: null });
  if (phase === "live" && l.phase === "freezetime") l.liveSince = now;

  if (self) {
    l.seenSelf = true;
    l.side = p!.team as Side;
    l.health = p!.state?.health ?? l.health;
    l.armor = p!.state?.armor ?? l.armor;
    l.money = p!.state?.money ?? l.money;
    l.kills = p!.match_stats?.kills ?? l.kills;
    l.assists = p!.match_stats?.assists ?? l.assists;
    l.deaths = p!.match_stats?.deaths ?? l.deaths;
    if (phase !== "freezetime") l.roundKills = Math.max(l.roundKills, p!.state?.round_kills ?? 0);
  }
  // Once you die the game sends whoever you are watching instead of you.
  const dead = self ? l.health === 0 : l.seenSelf && !!p?.steamid;
  if (dead && phase === "live" && !l.died) {
    l.died = true;
    l.health = 0;
    if (l.liveSince !== null) l.diedAt = Math.round((now - l.liveSince) / 1000);
  }
  l.phase = phase;
  l.bomb = g.round?.bomb ?? "";

  const winner = g.round?.win_team;
  const finished = phase === "over" && (winner === "CT" || winner === "T");
  if (finished && l.round !== null && l.seenSelf && l.side) {
    change.round = {
      id: newId(), date: new Date(now).toISOString(), map: name, round: l.round, side: l.side, won: winner === l.side,
      tags: [], note: "", matchId: l.matchId, kills: l.roundKills, died: l.died, ...(l.diedAt === undefined ? {} : { diedAt: l.diedAt }), ...(l.practice ? { practice: true } : {})
    };
    l.round = null;
  }
  if (l.side && (change.round || (newRound && self) || (over && prev.status !== "ended")) && played > 0) {
    change.match = {
      id: l.matchId, date: new Date(now).toISOString(), map: name, ...score(l),
      kills: l.kills, deaths: l.deaths, assists: l.assists, finished: over, ...(l.practice ? { practice: true } : {})
    };
  }
  return { live: l, change };
}

// The coach may only speak during a practice match. In a real one it stays silent to the end.
export const coachMayTalk = (l: Live) => l.practice && l.status === "live";
export const rankedInProgress = (l: Live, online: boolean) => online && l.status === "live" && !l.practice;
