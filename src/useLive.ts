import { useCallback, useEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { call } from "./backend";
import { AppData, Update } from "./storage";
import { Change, Gsi, Live, newLive, track } from "./tracker";

export type LiveStatus = { error: string | null; config: string | null };
const SILENT_MS = 40_000; // CS2 checks in every 15 seconds while it is open

export function useLive(data: React.RefObject<AppData>, update: Update, practice: () => boolean, follow: (prev: Live, next: Live, change: Change) => void, onQuiet: () => void, onStart: () => void) {
  const [live, setLive] = useState<Live>(newLive);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [online, setOnline] = useState(false);
  const state = useRef(live);
  const lastSeen = useRef(0);
  const start = useRef(onStart);
  start.current = onStart;
  const wantsPractice = useRef(practice);
  wantsPractice.current = practice;

  const receive = useCallback((g: Gsi) => {
    const now = Date.now();
    lastSeen.current = now;
    setOnline(true);
    const prev = state.current;
    const { live: next, change } = track(prev, g, now, data.current!.matches, wantsPractice.current());
    state.current = next;
    setLive(next);
    const { round, match, drop } = change;
    if (round || match || drop) {
      update(d => {
        let { rounds, matches } = d;
        if (drop) {
          rounds = rounds.filter(r => r.matchId !== drop);
          matches = matches.filter(m => m.id !== drop);
        }
        if (round && !rounds.some(r => r.matchId === round.matchId && r.round === round.round)) rounds = [...rounds, round];
        if (match) matches = [...matches.filter(m => m.id !== match.id), match];
        return { ...d, rounds, matches };
      });
    }
    follow(prev, next, change);
    if (change.started) start.current();
  }, [data, update, follow]);

  const refresh = useCallback(async () => {
    setStatus(await call<LiveStatus>("live_status").catch(() => ({ error: null, config: null })));
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      const on = Date.now() - lastSeen.current < SILENT_MS;
      setOnline(on);
      if (!on) onQuiet();
    }, 5000);
    // In a plain browser there is no CS2, so a "gsi" window event stands in for it.
    const fake = (e: Event) => receive((e as CustomEvent<Gsi>).detail);
    window.addEventListener("gsi", fake);
    const off = isTauri() ? listen<Gsi>("gsi", e => receive(e.payload)) : null;
    return () => {
      clearInterval(timer);
      window.removeEventListener("gsi", fake);
      off?.then(stop => stop());
    };
  }, [receive, refresh, onQuiet]);

  // Returns an error message, or nothing when it worked.
  const connect = async (folder?: string) => {
    try {
      await call("connect_cs2", { folder: folder ?? null });
      await refresh();
    } catch (e) { return String(e); }
  };
  const disconnect = async () => {
    try {
      await call("disconnect_cs2");
      await refresh();
    } catch (e) { return String(e); }
  };

  return { live, status, online, connect, disconnect };
}
export type LiveLink = ReturnType<typeof useLive>;
