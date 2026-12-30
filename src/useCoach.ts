import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "./backend";
import { Answer, ReviewAnswer, Tip, tipQuestion, reviewQuestion } from "./coach";
import { AppData, RoundEntry, Update } from "./storage";
import { Change, coachMayTalk, Live, rankedInProgress } from "./tracker";

export type TipState = { matchId: string; round: number; tip?: Tip; error?: string } | null;

export function useCoach(data: React.RefObject<AppData>, update: Update, rankedShots: boolean) {
  const [hasKey, setHasKey] = useState(false);
  const [practice, setPractice] = useState(false);
  const [tip, setTip] = useState<TipState>(null);
  const [reviewing, setReviewing] = useState("");
  const [reviewError, setReviewError] = useState<{ id: string; text: string } | null>(null);
  const wanted = useRef({ practice, hasKey, rankedShots });
  wanted.current = { practice, hasKey, rankedShots };
  const early = useRef<ReturnType<typeof setTimeout>>();
  const watching = useRef("");
  const locked = useRef(false);

  const checkKey = useCallback(() => call<boolean>("has_key").then(setHasKey, () => setHasKey(false)), []);
  useEffect(() => { checkKey(); return () => clearTimeout(early.current); }, [checkKey]);

  const spend = useCallback((usd: number) => {
    const month = new Date().toISOString().slice(0, 7);
    update(d => ({ ...d, spent: { month, usd: (d.spent.month === month ? d.spent.usd : 0) + usd } }));
  }, [update]);

  const giveTip = useCallback(async (live: Live, round: RoundEntry) => {
    setTip({ matchId: live.matchId, round: round.round });
    // A later round's tip always wins over a slow earlier one.
    const current = (t: TipState) => t?.matchId === live.matchId && t.round === round.round;
    try {
      const a = await call<Answer<Tip>>("ask", { question: tipQuestion(data.current!, live, round) });
      spend(a.cost);
      update(d => ({ ...d, rounds: d.rounds.map(r => (r.id === round.id ? { ...r, tip: a.data.headline } : r)) }));
      setTip(t => (current(t) ? { ...t!, tip: a.data } : t));
    } catch (e) {
      setTip(t => (current(t) ? { ...t!, error: String(e) } : t));
    }
  }, [data, spend, update]);

  // Called for every update from CS2, after it has been logged.
  const follow = useCallback((prev: Live, next: Live, change: Change) => {
    const { hasKey: ready, rankedShots: ranked } = wanted.current;
    const mark = (round: number | null, label: string, count: number) => {
      if (round !== null && watching.current) call("watch_mark", { round, label, count }).catch(() => {});
    };
    locked.current = rankedInProgress(next, true);

    const watch = ready && next.status === "live" && (next.practice || ranked) ? next.matchId : "";
    if (watch !== watching.current) {
      watching.current = watch;
      clearTimeout(early.current);
      (watch ? call("watch_start", { matchId: watch }) : call("watch_stop")).catch(() => {});
    }
    const round = next.round ?? change.round?.round ?? null;
    if (next.liveSince !== null && next.liveSince !== prev.liveSince) {
      clearTimeout(early.current);
      early.current = setTimeout(() => mark(round, "8 seconds in", 1), 8000);
    }
    if (next.died && !prev.died) { clearTimeout(early.current); mark(round, "just before you died", 3); }
    else if (next.roundKills > prev.roundKills && !next.died) mark(round, "right after a kill", 1);
    if (change.round) {
      clearTimeout(early.current);
      if (!change.round.died) mark(round, "round end", 1);
      if (ready && coachMayTalk(next)) giveTip(next, change.round);
    }
    // Practice is for one match. It switches off by itself, so the next queue is never coached.
    if (prev.status === "live" && next.status !== "live") setPractice(false);
    if (change.started) setTip(null);
  }, [giveTip]);

  const review = useCallback(async (id: string) => {
    if (locked.current) return;
    const m = data.current!.matches.find(x => x.id === id);
    if (!m) return;
    setReviewing(id);
    setReviewError(null);
    try {
      const a = await call<Answer<ReviewAnswer>>("ask", { question: reviewQuestion(data.current!, m) });
      spend(a.cost);
      const saved = { ...a.data, date: new Date().toISOString(), shots: a.shots };
      update(d => ({ ...d, matches: d.matches.map(x => (x.id === id ? { ...x, review: saved } : x)) }));
    } catch (e) {
      setReviewError({ id, text: String(e) });
    }
    setReviewing("");
  }, [data, spend, update]);

  const saveKey = async (key: string) => {
    try { await call("save_key", { key }); await checkKey(); } catch (e) { return String(e); }
  };
  const forgetKey = async () => {
    try { await call("forget_key"); await checkKey(); } catch (e) { return String(e); }
  };
  // When CS2 goes quiet the match is over or the game was closed.
  const unlock = useCallback(() => { locked.current = false; }, []);

  return { hasKey, saveKey, forgetKey, practice, setPractice, wanted, follow, unlock, tip, review, reviewing, reviewError };
}
export type Coach = ReturnType<typeof useCoach>;
