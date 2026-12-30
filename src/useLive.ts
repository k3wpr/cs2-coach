import { useCallback, useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AppData, Update } from "./storage";
import { Gsi, Live, newLive, track } from "./tracker";

export type LiveStatus = { error: string | null; config: string | null };
const SILENT_MS = 40_000; // CS2 checks in every 15 seconds while it is open

export function useLive(data: React.RefObject<AppData>, update: Update, onStart: () => void) {
  const [live, setLive] = useState<Live>(newLive);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [online, setOnline] = useState(false);
  const state = useRef(live);
  const lastSeen = useRef(0);
  const start = useRef(onStart);
  start.current = onStart;

  const receive = useCallback((g: Gsi) => {
    const now = Date.now();
    lastSeen.current = now;
    setOnline(true);
    const { live: next, change } = track(state.current, g, now, data.current!.matches);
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
    if (change.started) start.current();
  }, [data, update]);

  const refresh = useCallback(async () => {
    if (isTauri()) setStatus(await invoke<LiveStatus>("live_status"));
    else setStatus({ error: null, config: (window as { demoConfig?: string }).demoConfig ?? null });
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => setOnline(Date.now() - lastSeen.current < SILENT_MS), 5000);
    // In a plain browser there is no CS2, so a "gsi" window event stands in for it.
    const fake = (e: Event) => receive((e as CustomEvent<Gsi>).detail);
    window.addEventListener("gsi", fake);
    const off = isTauri() ? listen<Gsi>("gsi", e => receive(e.payload)) : null;
    return () => {
      clearInterval(timer);
      window.removeEventListener("gsi", fake);
      off?.then(stop => stop());
    };
  }, [receive, refresh]);

  // Returns an error message, or nothing when it worked.
  const connect = async (folder?: string) => {
    if (!isTauri()) return "This only works in the installed app.";
    try {
      await invoke("connect_cs2", { folder: folder ?? null });
      await refresh();
    } catch (e) { return String(e); }
  };
  const disconnect = async () => {
    try {
      await invoke("disconnect_cs2");
      await refresh();
    } catch (e) { return String(e); }
  };

  return { live, status, online, connect, disconnect };
}
export type LiveLink = ReturnType<typeof useLive>;
