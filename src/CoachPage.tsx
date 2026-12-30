import { useEffect, useState } from "react";
import { call } from "./backend";
import { AppData, formatDate, MatchEntry, Review, Update } from "./storage";
import { Coach } from "./useCoach";

type Props = { data: AppData; update: Update; coach: Coach; locked: boolean; goLive: () => void };

export default function CoachPage({ data, update, coach, locked, goLive }: Props) {
  const matches = [...data.matches].reverse();
  const [picked, setPicked] = useState("");
  const shown = matches.find(m => m.id === picked) ?? matches[0];

  if (!coach.hasKey) return <KeySetup coach={coach} />;
  return (
    <div className="page coach-page">
      <header className="page-head"><div><h1>AI Coach</h1><p>Match reviews, and live tips when you practice against bots.</p></div></header>
      {locked && <p className="coach-off">The coach is off until your match ends.</p>}
      {!matches.length && <div className="no-matches"><p>Play a match with CS2 connected and its review appears here.</p><button className="button primary" onClick={goLive}><span>Open Live page</span></button></div>}
      {shown && (
        <div className="review-split">
          <div className="match-list" role="group" aria-label="Matches">
            {matches.slice(0, 12).map(m => (
              <button key={m.id} aria-pressed={m.id === shown.id} onClick={() => setPicked(m.id)}>
                <b className={m.mine > m.theirs ? "good" : m.mine < m.theirs ? "bad" : ""}>{m.mine}:{m.theirs}</b>
                <span>{m.map}{m.practice ? ", practice" : ""}</span><span className="muted">{m.review ? "Reviewed" : formatDate(m.date)}</span>
              </button>
            ))}
          </div>
          <MatchReview key={shown.id} m={shown} coach={coach} locked={locked} />
        </div>
      )}
      <CoachSettings data={data} update={update} coach={coach} />
    </div>
  );
}

function KeySetup({ coach }: { coach: Coach }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError((await coach.saveKey(key)) ?? "");
    setBusy(false);
  }
  return (
    <div className="page setup">
      <h1>Connect your coach</h1>
      <p className="lead">The coach reviews your matches and gives you a tip between rounds when you practice. It needs an API key from Claude.</p>
      <ol className="steps">
        <li>In your browser, open <b className="copyable">platform.claude.com</b> and sign in or make an account.</li>
        <li>Add a small amount of credit. API use is billed there, separately from a Claude chat plan.</li>
        <li>Create an API key and paste it here.</li>
      </ol>
      <form className="folder" onSubmit={save}>
        <label htmlFor="api-key">Claude API key</label>
        <div><input id="api-key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} />
          <button className="button primary" type="submit" disabled={!key.trim() || busy}><span>{busy ? "Checking key" : "Save key"}</span></button></div>
      </form>
      {error && <p className="bad" role="alert">{error}</p>}
      <p className="muted">Windows stores the key in Credential Manager. The app sends it only to Claude.</p>
    </div>
  );
}

export function ReviewButton({ m, coach, locked }: { m: MatchEntry; coach: Coach; locked: boolean }) {
  const busy = coach.reviewing === m.id;
  return (
    <>
      <button className={`button primary ${busy ? "busy" : ""}`} disabled={locked || !!coach.reviewing} onClick={() => coach.review(m.id)}>
        <span role="status">{busy ? "Reviewing your match" : m.review ? "Review again" : "Review this match"}</span></button>
      {coach.reviewError?.id === m.id && <p className="bad" role="alert">{coach.reviewError.text}</p>}
    </>
  );
}

function MatchReview({ m, coach, locked }: { m: MatchEntry; coach: Coach; locked: boolean }) {
  return (
    <section className="review">
      <h2>{m.map}, {m.mine}:{m.theirs}</h2>
      <p className="muted">{m.kills} kills, {m.deaths} deaths, {m.assists} assists</p>
      {m.review && <ReviewBody r={m.review} />}
      <ReviewButton m={m} coach={coach} locked={locked} />
    </section>
  );
}

function ReviewBody({ r }: { r: Review }) {
  return (
    <div className="review-body">
      <p className="lead">{r.summary}</p>
      {r.problems.length > 0 && <h3>Fix first</h3>}
      {r.problems.map((p, i) => (
        <div className="problem" key={i} style={{ "--i": i } as React.CSSProperties}>
          <b>{p.title}</b><p>{p.detail}</p>
          {p.rounds.length > 0 && <span className="muted">{p.rounds.length === 1 ? "Round" : "Rounds"} {p.rounds.join(", ")}</span>}
        </div>
      ))}
      {r.drills.length > 0 && <h3>Practice</h3>}
      {r.drills.map((d, i) => <div className="drill" key={i}><b>{d.title}</b><p>{d.detail}</p></div>)}
      {r.strengths.length > 0 && <h3>Keep doing</h3>}
      {r.strengths.length > 0 && <ul>{r.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>}
      <p className="muted small">Written by AI from your match stats{r.shots ? ` and ${r.shots} screenshots` : " only, with no screenshots"}. It can be wrong.</p>
    </div>
  );
}

function CoachSettings({ data, update, coach }: { data: AppData; update: Update; coach: Coach }) {
  const [seen, setSeen] = useState<{ picture: string | null; error: string | null } | null>(null);
  const [error, setError] = useState("");
  const month = new Date().toISOString().slice(0, 7);
  const look = () => call<{ picture: string | null; error: string | null }>("last_seen").then(setSeen, () => {});
  useEffect(() => { look(); }, []);
  return (
    <section className="coach-settings">
      <h2>Coach settings</h2>
      <Toggle id="ranked-shots" on={data.rankedShots} onChange={on => update(d => ({ ...d, rankedShots: on }))} label="Take screenshots in ranked matches for the review afterwards"
        hint="Off by default. Nothing is sent or shown until the match ends, but FACEIT decides for itself what software it allows. Practice matches always use screenshots." />
      <div className="seen">
        <div><b>What the coach last saw</b>
          <p className="muted">{seen?.error ? `Screenshots aren't working: ${seen.error}` : seen?.picture ? "It only ever captures CS2 while it is the window in front." : "Nothing yet. Start a practice match, then check here that the picture shows your game."}</p>
          <button className="button" onClick={look}><span>Refresh</span></button></div>
        {seen?.picture && <img src={seen.picture} alt="Latest screenshot of CS2" />}
      </div>
      <p>AI cost this month: about ${(data.spent.month === month ? data.spent.usd : 0).toFixed(2)}</p>
      <button className="text-button" onClick={async () => setError((await coach.forgetKey()) ?? "")}>Remove API key</button>
      {error && <p className="bad" role="alert">{error}</p>}
    </section>
  );
}

export function Toggle({ id, on, onChange, label, hint, disabled }: { id: string; on: boolean; onChange: (on: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <div className="toggle">
      <button type="button" id={id} role="switch" aria-checked={on} aria-labelledby={`${id}-l`} disabled={disabled} onClick={() => onChange(!on)}><i /></button>
      <div><b id={`${id}-l`}>{label}</b>{hint && <p className="muted">{hint}</p>}</div>
    </div>
  );
}
