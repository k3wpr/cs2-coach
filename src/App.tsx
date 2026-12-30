import { useState } from "react";
import {
  Activity, BrainCircuit, Crosshair, LayoutDashboard, Settings,
  Target, TrendingUp, Gamepad2, ChevronRight,
  ShieldCheck, Plus, NotebookPen
} from "lucide-react";
import RatingChart from "./RatingChart";
import RatingPage from "./RatingPage";
import JournalPage from "./JournalPage";
import { AppData, formatDate, formatNumber, loadData, MAPS, ratingSummary, ROLES, saveData, signed, topMistakes } from "./storage";

type Tab = "Overview" | "Rating" | "Journal" | "AI Coach" | "Settings";

const navItems: { label: Tab; icon: typeof LayoutDashboard }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Rating", icon: TrendingUp },
  { label: "Journal", icon: NotebookPen },
  { label: "AI Coach", icon: BrainCircuit },
  { label: "Settings", icon: Settings }
];

function App() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [data, setData] = useState<AppData>(loadData);
  const [saveFailed, setSaveFailed] = useState(false);

  function update(next: AppData) {
    setData(next);
    setSaveFailed(!saveData(next));
  }

  const { mainMap, role, goal } = data;
  const summary = ratingSummary(data);
  const recent = data.rounds.slice(-50);
  const winRate = recent.length ? Math.round((recent.filter(r => r.won).length / recent.length) * 100) : null;
  const mistakes = topMistakes(data.rounds);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Crosshair size={20} /></div>
          <div><strong>CS2 COACH</strong><span>PLAYER DEVELOPMENT</span></div>
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${tab === label ? "active" : ""}`} onClick={() => setTab(label)}>
              <Icon size={17} /><span>{label}</span>{tab === label && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection"><span className="status-dot" /> Local workspace ready</div>
          <div className="version">CS2 COACH <span>v0.2.0 · PHASE 2</span></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="crumb">WORKSPACE <ChevronRight size={13} /> <b>{tab.toUpperCase()}</b></div>
          <div className="top-right"><span className="system-pill"><span className="status-dot" /> APP ONLINE</span><div className="avatar">CC</div></div>
        </header>
        {saveFailed && <div className="save-warning">Your last change could not be saved. It will be lost when the app closes.</div>}

        {tab === "Overview" && (
          <div className="content">
            <div className="page-heading">
              <div><div className="eyebrow">PLAYER DASHBOARD</div><h1>Welcome back.</h1><p>Log your rating after each match and a note after each round.</p></div>
              <div className="quick-actions"><button className="outline-button" onClick={() => setTab("Rating")}><Plus size={15}/> Add rating</button><button className="primary-button" onClick={() => setTab("Journal")}><NotebookPen size={15}/> Log a round</button></div>
            </div>

            <section className="hero-card">
              <div className="hero-copy">
                <div className="eyebrow light">PREMIER RATING</div>
                <div className="rating">{formatNumber(summary.current)}</div>
                <div className="rating-caption">{data.ratings.length ? `LAST UPDATED ${formatDate(data.ratings[data.ratings.length - 1].date).toUpperCase()}` : "STARTING RATING · ADD YOUR FIRST ENTRY"}</div>
                <div className="goal-row"><span>Next milestone</span><strong>{formatNumber(goal)}</strong></div>
                <div className="progress-track"><div className="progress-fill" style={{ width: `${summary.progress}%` }} /></div>
                <div className="progress-label"><span>Progress toward target</span><span>{Math.round(summary.progress)}%</span></div>
              </div>
              <div className="hero-art"><div className="ring ring-one" /><div className="ring ring-two" /><Crosshair size={92} strokeWidth={0.8} /></div>
              <div className="hero-foot"><span><span className="status-dot" /> PLAYER PROFILE LOADED</span><span>PREMIER · {role.toUpperCase()} · {mainMap.toUpperCase()}</span></div>
            </section>

            <div className="stat-grid">
              <Stat icon={<TrendingUp size={18}/>} label="LAST CHANGE" value={data.ratings.length > 1 ? signed(summary.lastChange) : "—"} note="Since previous entry" />
              <Stat icon={<Target size={18}/>} label="TO GOAL" value={formatNumber(summary.toGo)} note={`Goal ${formatNumber(goal)}`} />
              <Stat icon={<Crosshair size={18}/>} label="ROUND WIN RATE" value={winRate === null ? "—" : `${winRate}%`} note={`Last ${recent.length} logged rounds`} />
              <Stat icon={<Gamepad2 size={18}/>} label="PRIMARY MAP" value={mainMap} note={role} />
            </div>

            <section className="panel chart-panel">
              <div className="panel-title"><div><div className="eyebrow">LAST 30 ENTRIES</div><h3>Rating history</h3></div><Activity size={19} /></div>
              <RatingChart entries={data.ratings} goal={goal} />
            </section>

            <div className="lower-grid">
              <section className="panel">
                <div className="panel-title"><div><div className="eyebrow">FROM YOUR LAST 50 ROUNDS</div><h3>Current focus</h3></div><BrainCircuit size={19} /></div>
                {!mistakes.length && <p className="hint">Tag mistakes in your Journal and the most common ones will show here.</p>}
                {mistakes.map((m, i) => <div className="focus-item" key={m.tag}><span className="focus-number">0{i + 1}</span><div><b>{m.tag}</b></div><span className="priority">{m.count} {m.count === 1 ? "ROUND" : "ROUNDS"}</span></div>)}
              </section>
              <section className="panel">
                <div className="panel-title"><div><div className="eyebrow">JOURNAL</div><h3>Latest rounds</h3></div><NotebookPen size={19} /></div>
                {!data.rounds.length && <p className="hint">No rounds logged yet.</p>}
                {data.rounds.slice(-4).reverse().map(r => <div className="focus-item" key={r.id}><span className="focus-number">R{r.round}</span><div><b>{r.map} · {r.side}</b><p>{r.note || r.tags.join(", ") || "No note"}</p></div><span className={`priority ${r.won ? "win" : ""}`}>{r.won ? "WON" : "LOST"}</span></div>)}
              </section>
            </div>
            <div className="notice"><ShieldCheck size={16}/><span><b>Private:</b> Your entries are saved on this PC only. You type them in yourself. The app does not connect to CS2 or send data to an AI service.</span></div>
          </div>
        )}

        {tab === "Rating" && <RatingPage data={data} update={update} />}
        {tab === "Journal" && <JournalPage data={data} update={update} />}
        {tab === "AI Coach" && <Placeholder icon={<BrainCircuit size={25}/>} title="Your AI coach is being prepared" text="Cloud AI analysis will be added after capture and match data are working. No gameplay is uploaded in this build." />}
        {tab === "Settings" && (
          <div className="content settings-content">
            <div className="page-heading"><div><div className="eyebrow">CONFIGURATION</div><h1>Player settings</h1><p>Changes are saved automatically.</p></div></div>
            <section className="panel settings-panel">
              <div className="panel-title"><div><div className="eyebrow">PLAYER PROFILE</div><h3>Competitive details</h3></div><Settings size={19}/></div>
              <NumberField label="Starting rating (used until you add your first entry)" value={data.startRating} onChange={startRating => update({ ...data, startRating })} />
              <NumberField label="Target Premier rating" value={goal} onChange={next => update({ ...data, goal: next })} />
              <label>Primary map<select value={mainMap} onChange={e => update({ ...data, mainMap: e.target.value })}>{MAPS.map(m => <option key={m}>{m}</option>)}</select></label>
              <label>Preferred role<select value={role} onChange={e => update({ ...data, role: e.target.value })}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></label>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <label>{label}<input value={value || ""} onChange={e => onChange(Number(e.target.value.replace(/\D/g, "").slice(0, 5)))} inputMode="numeric" /></label>;
}

function Stat({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className="stat-icon">{icon}</div></div><strong>{value}</strong><small>{note}</small></div>;
}

function Placeholder({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="content"><div className="page-heading"><div><div className="eyebrow">COMING IN A LATER PHASE</div><h1>{title}</h1><p>{text}</p></div></div><div className="panel placeholder-panel"><div className="empty-icon">{icon}</div><h3>Not connected yet</h3><p>This section will become active as the project progresses.</p></div></div>;
}

export default App;
