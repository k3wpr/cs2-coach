import { useState } from "react";
import {
  Activity, BrainCircuit, Crosshair, LayoutDashboard, Settings,
  Target, TrendingUp, Gamepad2, ChevronRight, CircleDot,
  ShieldCheck, Clock3, Plus, Radio
} from "lucide-react";

type Tab = "Overview" | "Sessions" | "AI Coach" | "Settings";

const navItems: { label: Tab; icon: typeof LayoutDashboard }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Sessions", icon: Activity },
  { label: "AI Coach", icon: BrainCircuit },
  { label: "Settings", icon: Settings }
];

function App() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [rating, setRating] = useState("21000");
  const [goal, setGoal] = useState("22000");
  const [mainMap, setMainMap] = useState("Mirage");
  const [role, setRole] = useState("Rifler");
  const [saved, setSaved] = useState(false);

  const progress = Math.max(0, Math.min(100,
    ((Number(rating) - 21000) / Math.max(1, Number(goal) - 21000)) * 100
  ));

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
          <div className="version">CS2 COACH <span>v0.1.0 · PHASE 1</span></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="crumb">WORKSPACE <ChevronRight size={13} /> <b>{tab.toUpperCase()}</b></div>
          <div className="top-right"><span className="system-pill"><span className="status-dot" /> APP ONLINE</span><div className="avatar">CC</div></div>
        </header>

        {tab === "Overview" && (
          <div className="content">
            <div className="page-heading">
              <div><div className="eyebrow">PLAYER DASHBOARD</div><h1>Welcome back.</h1><p>Your improvement starts with deliberate practice.</p></div>
              <div className="build-tag"><CircleDot size={13} /> FOUNDATION BUILD</div>
            </div>

            <section className="hero-card">
              <div className="hero-copy">
                <div className="eyebrow light">PREMIER RATING</div>
                <div className="rating">{Number(rating).toLocaleString("en-US")}</div>
                <div className="rating-caption">CURRENT PERSONAL BEST / BASELINE</div>
                <div className="goal-row"><span>Next milestone</span><strong>{Number(goal).toLocaleString("en-US")}</strong></div>
                <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
                <div className="progress-label"><span>Progress toward target</span><span>{Math.round(progress)}%</span></div>
              </div>
              <div className="hero-art"><div className="ring ring-one" /><div className="ring ring-two" /><Crosshair size={92} strokeWidth={0.8} /></div>
              <div className="hero-foot"><span><span className="status-dot" /> PLAYER PROFILE LOADED</span><span>PREMIER · RIFLER · {mainMap.toUpperCase()}</span></div>
            </section>

            <div className="section-head"><div><div className="eyebrow">YOUR PROFILE</div><h2>Performance overview</h2></div><span className="muted small">Baseline values · editable in Settings</span></div>
            <div className="stat-grid">
              <Stat icon={<Target size={18}/>} label="CURRENT RATING" value={Number(rating).toLocaleString("en-US")} note="Premier" />
              <Stat icon={<TrendingUp size={18}/>} label="TARGET RATING" value={Number(goal).toLocaleString("en-US")} note="Next milestone" />
              <Stat icon={<Gamepad2 size={18}/>} label="PRIMARY MAP" value={mainMap} note="Map specialization" />
              <Stat icon={<Crosshair size={18}/>} label="PLAYER ROLE" value={role} note="Preferred playstyle" />
            </div>

            <div className="lower-grid">
              <section className="panel">
                <div className="panel-title"><div><div className="eyebrow">COACHING PRIORITIES</div><h3>Current focus</h3></div><BrainCircuit size={19} /></div>
                <div className="focus-item"><span className="focus-number">01</span><div><b>Opening duel consistency</b><p>Review first engagements for timing, crosshair placement, and fight selection.</p></div><span className="priority">HIGH</span></div>
                <div className="focus-item"><span className="focus-number">02</span><div><b>Trade discipline</b><p>Reduce isolated fights and improve spacing with teammates.</p></div><span className="priority">HIGH</span></div>
                <div className="focus-item"><span className="focus-number">03</span><div><b>Mirage mid-round decisions</b><p>Practice converting map control into coordinated site pressure.</p></div><span className="priority normal">MED</span></div>
              </section>
              <section className="panel session-panel">
                <div className="panel-title"><div><div className="eyebrow">SESSION TRACKER</div><h3>Match activity</h3></div><Clock3 size={19} /></div>
                <div className="empty-state"><div className="empty-icon"><Radio size={22}/></div><b>No sessions recorded yet</b><p>Session recording and CS2 integration arrive in a later phase.</p><button className="outline-button" onClick={() => setTab("Sessions")}><Plus size={15}/> View sessions</button></div>
              </section>
            </div>
            <div className="notice"><ShieldCheck size={16}/><span><b>Phase 1:</b> This build is a working desktop UI and editable local profile. It does not yet capture gameplay, connect to CS2, or send data to an AI service.</span></div>
          </div>
        )}

        {tab === "Sessions" && <Placeholder icon={<Activity size={25}/>} title="Session history" text="Match recording, CS2 event integration, and session analytics are planned for Phase 2." />}
        {tab === "AI Coach" && <Placeholder icon={<BrainCircuit size={25}/>} title="Your AI coach is being prepared" text="Cloud AI analysis will be added after capture and match data are working. No gameplay is uploaded in this Phase 1 build." />}
        {tab === "Settings" && (
          <div className="content settings-content">
            <div className="page-heading"><div><div className="eyebrow">CONFIGURATION</div><h1>Player settings</h1><p>Set your coaching profile and rating target.</p></div></div>
            <section className="panel settings-panel">
              <div className="panel-title"><div><div className="eyebrow">PLAYER PROFILE</div><h3>Competitive details</h3></div><Settings size={19}/></div>
              <label>Current Premier rating<input value={rating} onChange={e => setRating(e.target.value.replace(/\D/g, ""))} inputMode="numeric" /></label>
              <label>Target Premier rating<input value={goal} onChange={e => setGoal(e.target.value.replace(/\D/g, ""))} inputMode="numeric" /></label>
              <label>Primary map<select value={mainMap} onChange={e => setMainMap(e.target.value)}>{["Mirage","Dust II","Inferno","Ancient","Anubis","Nuke","Train"].map(m => <option key={m}>{m}</option>)}</select></label>
              <label>Preferred role<select value={role} onChange={e => setRole(e.target.value)}>{["Rifler","Entry fragger","AWPer","Support","Lurker"].map(r => <option key={r}>{r}</option>)}</select></label>
              <button className="primary-button" onClick={() => { setSaved(true); window.setTimeout(() => setSaved(false), 2200); }}>Save profile</button>
              {saved && <div className="saved-message">Profile updated for this app session.</div>}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className="stat-icon">{icon}</div></div><strong>{value}</strong><small>{note}</small></div>;
}

function Placeholder({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="content"><div className="page-heading"><div><div className="eyebrow">COMING IN A LATER PHASE</div><h1>{title}</h1><p>{text}</p></div></div><div className="panel placeholder-panel"><div className="empty-icon">{icon}</div><h3>Not connected yet</h3><p>This section will become active as the project progresses.</p></div></div>;
}

export default App;
