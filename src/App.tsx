import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Crosshair } from "lucide-react";
import JournalPage from "./JournalPage";
import LivePage from "./LivePage";
import { RollingNumber, useCrosshair, usePauseInBackground } from "./motion";
import RatingChart from "./RatingChart";
import RatingLadder from "./RatingLadder";
import RatingPage, { RatingForm } from "./RatingPage";
import RoundStrip, { StripKey } from "./RoundStrip";
import { AppData, formatDate, formatNumber, loadData, MAPS, newId, ratingSummary, ROLES, RoundEntry, saveData, signed, topMistakes, Update } from "./storage";
import { tierIndex, tierOf } from "./tiers";
import { useLive } from "./useLive";

const TABS = ["Overview", "Live", "Rating", "Journal", "AI Coach", "Settings"] as const;
type Tab = (typeof TABS)[number];
type Win = { title: string; rating: number };

export default function App() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [back, setBack] = useState(false);
  const [data, setData] = useState<AppData>(loadData);
  const [saveFailed, setSaveFailed] = useState(false);
  const [win, setWin] = useState<Win | null>(null);
  usePauseInBackground();

  const summary = ratingSummary(data);
  const tier = tierOf(summary.current);

  // The ref always holds the newest data, because CS2 can log a round at any moment.
  const latest = useRef(data);
  const update: Update = useCallback(change => {
    latest.current = change(latest.current);
    setData(latest.current);
    setSaveFailed(!saveData(latest.current));
  }, []);
  const link = useLive(latest, update, () => { if (tab === "Overview") go("Live"); });
  const inMatch = link.online && link.live.status === "live";

  function go(next: Tab) {
    setBack(TABS.indexOf(next) < TABS.indexOf(tab));
    setTab(next);
    window.scrollTo(0, 0);
  }
  function addRating(rating: number) {
    const before = summary.current;
    const entry = { id: newId(), date: new Date().toISOString(), rating };
    update(d => ({ ...d, ratings: [...d.ratings, entry] }));
    if (!data.ratings.length) return;
    if (tierIndex(rating) > tierIndex(before)) setWin({ title: `${tierOf(rating).name} tier`, rating });
    else if (before < data.goal && rating >= data.goal) setWin({ title: "Target reached", rating });
  }

  return (
    <div className="app" style={{ "--tier": tier.color } as React.CSSProperties}>
      <Nav tab={tab} go={go} inMatch={inMatch} player={`${data.role}, ${data.mainMap}`} />
      {saveFailed && <div className="save-warning" role="alert">Your last change could not be saved. It will be lost when the app closes.</div>}
      <main key={tab} className={back ? "from-left" : "from-right"}>
        {tab === "Overview" && <Overview data={data} go={go} addRating={addRating} />}
        {tab === "Live" && <LivePage data={data} update={update} addRating={addRating} link={link} />}
        {tab === "Rating" && <RatingPage data={data} update={update} addRating={addRating} />}
        {tab === "Journal" && <JournalPage data={data} update={update} />}
        {tab === "AI Coach" && <Coach data={data} go={go} />}
        {tab === "Settings" && <SettingsPage data={data} update={update} />}
      </main>
      {win && <Celebrate win={win} done={() => setWin(null)} />}
    </div>
  );
}

function Nav({ tab, go, player, inMatch }: { inMatch: boolean; tab: Tab; go: (t: Tab) => void; player: string }) {
  const nav = useRef<HTMLElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = nav.current?.querySelector<HTMLElement>("[aria-current]");
      if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tab, inMatch]);

  return (
    <div className="topbar">
      <div className="brand"><Crosshair size={22} strokeWidth={2.4} /> CS2 Coach</div>
      <nav ref={nav}>
        <i className="nav-bar" style={{ transform: `translateX(${bar.left}px) skewX(-14deg)`, width: bar.width }} />
        {TABS.map(t => <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => go(t)}>{t}{t === "Live" && inMatch && <i className="on-air" title="Match in progress" />}</button>)}
      </nav>
      <button className="player" onClick={() => go("Settings")} title="Change in Settings">{player}</button>
    </div>
  );
}

function Overview({ data, go, addRating }: { data: AppData; go: (t: Tab) => void; addRating: (n: number) => void }) {
  const s = ratingSummary(data);
  const { area, hair } = useCrosshair();
  const recent = data.rounds.slice(-50);
  const rate = (list: RoundEntry[]) => list.length ? Math.round((list.filter(r => r.won).length / list.length) * 100) : null;
  const winRate = rate(recent);
  const mistakes = topMistakes(data.rounds);
  const most = Math.max(1, ...mistakes.map(m => m.count));

  return (
    <>
      <section className="hero" ref={area}>
        <div className="hero-bands" aria-hidden="true"><i /><i /><i /></div>
        {hair}
        <div className="hero-inner">
          <div className="hero-top">
            <div>
              <h1>Premier rating</h1>
              <div className="big"><RollingNumber value={s.current} />
                {data.ratings.length > 1 && s.lastChange !== 0 && <span key={data.ratings.length} className={`delta ${s.lastChange > 0 ? "up" : "down"}`}><span>{signed(s.lastChange)}</span></span>}
              </div>
              <p>{data.ratings.length ? `Updated ${formatDate(data.ratings[data.ratings.length - 1].date)}. ` : "This is your starting rating. "}
                {s.toGo ? `${formatNumber(s.toGo)} to your target.` : "You have reached your target. Set a new one in Settings."}</p>
            </div>
            <RatingForm id="overview-new" addRating={addRating} placeholder={s.current} />
          </div>
          <RatingLadder rating={s.current} goal={data.goal} />
        </div>
      </section>

      <div className="page">
        <div className="split">
          <section className="panel">
            <h2>Rating history</h2>
            {data.ratings.length ? <RatingChart entries={data.ratings} goal={data.goal} />
              : <p className="empty">Add the rating from your next match and your chart starts drawing here.</p>}
          </section>
          <section className="focus">
            <h2>Work on this</h2>
            {!mistakes.length && <p className="empty">Tag what went wrong when you log a round. Your most common mistakes show up here.</p>}
            {mistakes.map((m, i) => (
              <div className="mistake" key={m.tag} style={{ "--i": i } as React.CSSProperties}>
                <div><b>{m.tag}</b><span>{m.count} {m.count === 1 ? "round" : "rounds"}</span></div>
                <div className="meter"><i style={{ width: `${(m.count / most) * 100}%` }} /></div>
              </div>
            ))}
            {mistakes.length > 0 && <p className="muted">From your last {recent.length} rounds.</p>}
          </section>
        </div>

        <section className="rounds">
          <div className="rounds-head">
            <div><h2>Recent rounds</h2>{recent.length > 0 && <StripKey />}</div>
            <button className="button primary" onClick={() => go("Journal")}><span>Log a round</span></button>
          </div>
          {!recent.length ? <><RoundStrip rounds={[]} slots={50} /><p className="empty">Each round you log fills a slot.</p></> : <>
            <RoundStrip rounds={recent} slots={50} />
            <dl className="figures">
              <div><dt>Rounds won</dt><dd>{winRate}%</dd></div>
              {(["CT", "T"] as const).map(side => { const r = rate(recent.filter(x => x.side === side)); return <div key={side}><dt>On {side} side</dt><dd className={side === "CT" ? "ct" : "t"}>{r === null ? "None yet" : `${r}%`}</dd></div>; })}
            </dl>
          </>}
        </section>
        <p className="privacy">Everything you enter stays on this PC. Nothing is sent online or to an AI service.</p>
      </div>
    </>
  );
}

function Coach({ data, go }: { data: AppData; go: (t: Tab) => void }) {
  const mistakes = topMistakes(data.rounds);
  return (
    <div className="page coach">
      <div className="sight" aria-hidden="true"><i /><i /><i /><i /><b /></div>
      <h1>The AI coach isn't connected yet</h1>
      <p>It comes in a later version and will use the matches you track live. Nothing is uploaded today.</p>
      <p>{mistakes.length ? <>For now, your most common tag is <strong>{mistakes[0].tag}</strong>, in {mistakes[0].count} {mistakes[0].count === 1 ? "round" : "rounds"}.</> : "For now, log your rounds. Your most common mistakes show up on the Overview page."}</p>
      <button className="button primary" onClick={() => go("Journal")}><span>Log a round</span></button>
    </div>
  );
}

function SettingsPage({ data, update }: { data: AppData; update: Update }) {
  return (
    <div className="page settings">
      <header className="page-head"><div><h1>Settings</h1><p>Changes save automatically.</p></div></header>
      <NumberField id="set-goal" label="Target Premier rating" value={data.goal} onChange={goal => update(d => ({ ...d, goal }))} />
      <NumberField id="set-start" label="Starting rating" hint="Used until you add your first rating." value={data.startRating} onChange={startRating => update(d => ({ ...d, startRating }))} />
      <div className="group"><span className="label">Main map</span><div className="chips">{MAPS.map(m => <button type="button" className="chip" key={m} aria-pressed={data.mainMap === m} onClick={() => update(d => ({ ...d, mainMap: m }))}>{m}</button>)}</div></div>
      <div className="group"><span className="label">Role</span><div className="chips">{ROLES.map(r => <button type="button" className="chip" key={r} aria-pressed={data.role === r} onClick={() => update(d => ({ ...d, role: r }))}>{r}</button>)}</div></div>
    </div>
  );
}

// Saves shortly after typing stops, so half-typed numbers are never stored.
function NumberField({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const save = useRef(onChange);
  save.current = onChange;
  useEffect(() => {
    const n = Number(draft);
    if (!n || n === value) return;
    const t = setTimeout(() => save.current(n), 600);
    return () => clearTimeout(t);
  }, [draft, value]);
  function leave() {
    const n = Number(draft);
    if (!n) setDraft(String(value));
    else if (n !== value) onChange(n);
  }
  return (
    <label className="group" htmlFor={id}><span className="label">{label}</span>
      <input id={id} autoComplete="off" inputMode="numeric" value={draft} onChange={e => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))} onBlur={leave} />
      {hint && <span className="muted">{hint}</span>}
    </label>
  );
}

function Celebrate({ win, done }: { win: Win; done: () => void }) {
  const end = useRef(done);
  end.current = done;
  useEffect(() => { const t = setTimeout(() => end.current(), 2800); return () => clearTimeout(t); }, [win]);
  return (
    <div className="celebrate" role="status" onClick={done}>
      <i /><i /><i />
      <div><span>{win.title}</span><b>{formatNumber(win.rating)}</b></div>
    </div>
  );
}
