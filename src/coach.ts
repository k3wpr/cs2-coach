// What the coach is told and what it must answer. No UI in here.
import { AppData, MatchEntry, Review, RoundEntry } from "./storage";
import { Live, score } from "./tracker";

export type Tip = { headline: string; why: string; next: string };

const text = { type: "string" };
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown) => ({ type: "array", items });

const BASE = `You are a Counter-Strike 2 coach for one player. You get facts the game reported, and sometimes screenshots from the player's own screen.
The reported facts are always right. Screenshots are single moments, so only mention what is clearly visible and never guess what happened between them. After a death, the screen may show a teammate instead of the player.
Coach habits the player controls: crosshair placement, positioning, timing, trading, utility, economy and movement. If there is not enough to go on, say so plainly and give one thing to try. Never invent events, enemy names or statistics.
Talk to the player as "you". Use plain words, short sentences and no hype.`;

export function describe(r: RoundEntry) {
  return [
    `Round ${r.round}: ${r.won ? "won" : "lost"} on ${r.side}`,
    r.kills !== undefined && `${r.kills} kills`,
    r.died === true && (r.diedAt !== undefined ? `died ${r.diedAt}s after the round went live` : "died"),
    r.died === false && "survived",
    r.tags.length > 0 && `player tagged: ${r.tags.join(", ")}`,
    r.note && `player's note: "${r.note}"`,
    r.tip && `you told them: "${r.tip}"`
  ].filter(Boolean).join("; ");
}

const player = (d: AppData) => `Player: Premier rating ${d.ratings[d.ratings.length - 1]?.rating ?? d.startRating}, plays ${d.role}.`;

export function tipQuestion(d: AppData, live: Live, done: RoundEntry) {
  const past = d.rounds.filter(r => r.matchId === live.matchId && r.round < done.round).slice(-8);
  const s = score(live);
  return {
    system: `${BASE}\nThis is a practice match against bots, and the player reads your tip in the few seconds before the next round. Pick the single most useful thing. Do not repeat advice you already gave unless the same mistake came back.`,
    prompt: `${player(d)}\nMap ${live.map}, score ${s.mine}:${s.theirs}, now on ${live.side}. Money at last report: $${live.money}.\nEarlier rounds:\n${past.map(describe).join("\n") || "none"}\n\nThe round that just ended:\n${describe(done)}\n\nGive one tip for the next round.`,
    schema: obj({
      headline: { ...text, description: "The tip itself as an instruction, at most 8 words" },
      why: { ...text, description: "What you saw that led to it, one sentence, at most 20 words" },
      next: { ...text, description: "Exactly what to do next round, one sentence, at most 20 words" }
    }),
    effort: "low", maxTokens: 4000, seconds: 25, matchId: live.matchId, rounds: [done.round], maxShots: 6
  };
}

export function reviewQuestion(d: AppData, m: MatchEntry) {
  const rounds = d.rounds.filter(r => r.matchId === m.id).sort((a, b) => a.round - b.round);
  // Lost rounds and deaths teach the most, so their pictures go first if there are too many.
  const weight = (r: RoundEntry) => (r.won ? 0 : 2) + (r.died ? 1 : 0);
  const order = [...rounds].sort((a, b) => weight(b) - weight(a)).map(r => r.round);
  const result = m.mine > m.theirs ? "won" : m.mine < m.theirs ? "lost" : "drew";
  return {
    system: `${BASE}\nReview a whole match after it ended. Look for patterns across rounds rather than single events, and point to round numbers as evidence. Keep it short enough to read in two minutes.`,
    prompt: `${player(d)}\n${m.practice ? "Practice match against bots" : "Competitive match"} on ${m.map}. The player ${result} ${m.mine}:${m.theirs}${m.finished ? "" : " (left or not finished)"}, with ${m.kills} kills, ${m.deaths} deaths and ${m.assists} assists.\n\n${rounds.map(describe).join("\n")}\n\nReview this match.`,
    schema: obj({
      summary: { ...text, description: "Two sentences on how the match went and the main reason" },
      strengths: { ...list(text), description: "One to three things that worked" },
      problems: { ...list(obj({ title: text, detail: { ...text, description: "One or two sentences with the evidence" }, rounds: list({ type: "integer" }) })), description: "Up to three, biggest first" },
      drills: { ...list(obj({ title: text, detail: { ...text, description: "How to practise it, one or two sentences" } })), description: "One or two" }
    }),
    effort: "medium", maxTokens: 16000, seconds: 180, matchId: m.id, rounds: order, maxShots: 40
  };
}

export type Answer<T> = { data: T; cost: number; shots: number };
export type ReviewAnswer = Omit<Review, "date" | "shots">;
