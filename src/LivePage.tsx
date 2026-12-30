import { useState } from "react";
import { Bomb } from "lucide-react";
import { ReviewButton, Toggle } from "./CoachPage";
import { DeleteButton, RatingForm } from "./RatingPage";
import RoundStrip, { StripKey } from "./RoundStrip";
import { AppData, formatDate, GOOD_TAGS, ratingSummary, RoundEntry, TAGS, Update } from "./storage";
import { Live, score } from "./tracker";
import { Coach } from "./useCoach";
import { LiveLink } from "./useLive";

type Props = { data: AppData; update: Update; addRating: (n: number) => void; link: LiveLink; coach: Coach; openCoach: () => void };

export default function LivePage({ data, update, addRating, link, coach, openCoach }: Props) {
  const { live, status, online } = link;
  const showMatch = live.status === "ended" || (online && live.status === "live");
  const saved = data.matches.find(m => m.id === live.matchId);
  const rounds = data.rounds.filter(r => r.matchId && r.matchId === live.matchId);

  if (status?.error) return <div className="page"><h1>Live tracking couldn't start</h1><p className="lead">{status.error}</p></div>;
  if (status && !status.config && !showMatch) return <><Setup link={link} /><Matches data={data} update={update} /></>;

  return (
    <>
      {showMatch ? <Scoreboard live={live} rounds={rounds} data={data} addRating={addRating} /> : <Waiting live={live} online={online}><PracticeSwitch coach={coach} openCoach={openCoach} /></Waiting>}
      {showMatch && live.status === "live" && (live.practice ? <TipPanel coach={coach} live={live} openCoach={openCoach} />
        : <div className="page tip-page"><p className="coach-off">Tracking only. The coach stays off until this match ends.</p></div>)}
      {live.status === "ended" && saved && coach.hasKey && <div className="page tip-page after"><ReviewButton m={saved} coach={coach} locked={false} />{saved.review && <button className="button" onClick={openCoach}><span>Read the review</span></button>}</div>}
      {live.status === "ended" && coach.hasKey && <div className="page tip-page"><PracticeSwitch coach={coach} openCoach={openCoach} /></div>}
      {showMatch && rounds.length > 0 && <TagRounds key={live.matchId} rounds={rounds} update={update} />}
      <Matches data={data} update={update} />
      {status?.config && <Connection link={link} />}
    </>
  );
}

function Setup({ link }: { link: LiveLink }) {
  const [error, setError] = useState("");
  const [folder, setFolder] = useState("");
  const missing = error === "NOT_FOUND";
  const [ask, setAsk] = useState(false);
  async function go(f?: string) {
    const e = await link.connect(f);
    setError(e ?? "");
    if (e === "NOT_FOUND") setAsk(true);
  }
  return (
    <div className="page setup">
      <h1>Let CS2 log your rounds</h1>
      <p className="lead">Connect once and each competitive match logs itself: score, side, kills, and when you died. You only add what went wrong.</p>
      <p className="muted">This uses Game State Integration, a feature built into CS2. The button adds one small file to your CS2 folder. CS2 then sends your match data to this app, on this PC only. The app never reads or changes the game itself.</p>
      <button className="button primary" onClick={() => go()}><span>Connect CS2</span></button>
      {error && !missing && <p className="bad" role="alert">{error}</p>}
      {ask && (
        <form className="folder" onSubmit={e => { e.preventDefault(); go(folder); }}>
          <label htmlFor="cs2-folder">CS2 wasn't found automatically. In Steam, right-click CS2, choose Manage, then Browse local files, and paste that folder's address here.</label>
          <div><input id="cs2-folder" value={folder} onChange={e => setFolder(e.target.value)} placeholder="D:\SteamLibrary\steamapps\common\Counter-Strike Global Offensive" />
            <button className="button" type="submit" disabled={!folder.trim()}><span>Use this folder</span></button></div>
        </form>
      )}
    </div>
  );
}

function Waiting({ live, online, children }: { live: Live; online: boolean; children: React.ReactNode }) {
  const [title, text] = !online ? ["Waiting for CS2", "Start CS2. If it was already open when you connected, restart it once so it picks up the connection."]
    : live.status === "warmup" ? [`Warmup on ${live.map}`, "Logging starts with the first round."]
    : live.status === "untracked" ? [`Playing on ${live.map}`, "This mode isn't logged. Only competitive matches are."]
    : ["CS2 is connected", "Queue up. This page switches to your match when it starts."];
  return (
    <div className="page coach waiting">
      <div className={`sight ${online ? "" : "searching"}`} aria-hidden="true"><i /><i /><i /><i /><b /></div>
      <h1>{title}</h1><p>{text}</p>
      {children}
    </div>
  );
}

function PracticeSwitch({ coach, openCoach }: { coach: Coach; openCoach: () => void }) {
  if (!coach.hasKey) return <button className="button" onClick={openCoach}><span>Set up the AI coach</span></button>;
  return (
    <div className="practice-switch">
      <Toggle id="practice" on={coach.practice} onChange={coach.setPractice} label="Next match is practice against bots"
        hint="The coach watches your screen and gives you a tip here after each round. Leave this off for ranked and FACEIT. It switches off when the match ends." />
    </div>
  );
}

function TipPanel({ coach, live, openCoach }: { coach: Coach; live: Live; openCoach: () => void }) {
  const t = coach.tip?.matchId === live.matchId ? coach.tip : null;
  if (!coach.hasKey) return <div className="page tip-page"><button className="button" onClick={openCoach}><span>Set up the AI coach</span></button></div>;
  return (
    <div className="page tip-page">
      <section className={`tip-panel ${t && !t.tip && !t.error ? "thinking" : ""}`} aria-live="polite" key={t ? `${t.round}${t.tip ? "t" : ""}` : "none"}>
        {!t ? <><h2>Coach is watching</h2><p>Your first tip comes after this round.</p></>
          : t.error ? <><h2>No tip for round {t.round}</h2><p>{t.error}</p></>
          : !t.tip ? <h2>Looking at round {t.round}</h2>
          : <><h2>{t.tip.headline}</h2><p>{t.tip.why}</p><p><b>Next round:</b> {t.tip.next}</p></>}
      </section>
    </div>
  );
}

function Scoreboard({ live, rounds, data, addRating }: { live: Live; rounds: RoundEntry[]; data: AppData; addRating: (n: number) => void }) {
  const s = score(live);
  const ended = live.status === "ended";
  const result = s.mine > s.theirs ? "won" : s.mine < s.theirs ? "lost" : "drew";
  const [rated, setRated] = useState("");
  const status = ended ? `You ${result} on ${live.map}`
    : live.phase === "over" ? "Round over" : live.phase === "freezetime" ? "Buy time" : live.health === 0 ? "You're down" : "Round live";

  return (
    <section className={`hero live side-${live.side === "T" ? "t" : "ct"}`}>
      <div className="hero-bands" aria-hidden="true"><i /><i /><i /></div>
      <div className="hero-inner">
        <div className="hero-top">
          <div>
            <h1>{ended ? status : `${live.map}, ${live.side === "T" ? "T" : "CT"} side`}</h1>
            <div className="big" aria-label={`${s.mine} to ${s.theirs}`}><b key={`m${s.mine}`}>{s.mine}</b><span>:</span><b key={`t${s.theirs}`}>{s.theirs}</b></div>
            {!ended && <p className="live-status">{status}{live.bomb === "planted" && <span className="bomb"><Bomb size={16} /> Bomb planted</span>}</p>}
          </div>
          {ended ? (rated === live.matchId ? <p>Rating saved.</p>
              : <RatingForm id="live-rating" placeholder={ratingSummary(data).current} addRating={n => { addRating(n); setRated(live.matchId); }} />)
            : (
              <div className="vitals">
                <div className="health"><span>Health</span><b>{live.health}</b></div>
                <div className="meter"><i style={{ width: `${live.health}%` }} className={live.health <= 30 ? "low" : ""} /></div>
                <div className="kills" aria-label={`${live.roundKills} kills this round`}>{Array.from({ length: live.roundKills }, (_, i) => <i key={i} />)}<span>{live.roundKills ? `${live.roundKills} this round` : "No kills this round"}</span></div>
              </div>
            )}
        </div>
        <div className="live-foot">
          <dl className="figures">
            <div><dt>Kills</dt><dd key={live.kills}>{live.kills}</dd></div>
            <div><dt>Deaths</dt><dd key={live.deaths}>{live.deaths}</dd></div>
            <div><dt>Assists</dt><dd key={live.assists}>{live.assists}</dd></div>
          </dl>
          <RoundStrip rounds={rounds} slots={24} />
        </div>
      </div>
    </section>
  );
}

const facts = (r: RoundEntry) => [
  r.kills !== undefined && `${r.kills} ${r.kills === 1 ? "kill" : "kills"}`,
  r.died === false && "survived",
  r.died && (r.diedAt !== undefined ? `died ${r.diedAt}s in` : "died")
].filter(Boolean).join(", ");

function TagRounds({ rounds, update }: { rounds: RoundEntry[]; update: Update }) {
  const [picked, setPicked] = useState("");
  const list = [...rounds].reverse();
  const open = rounds.some(r => r.id === picked) ? picked : list[0].id;
  const edit = (id: string, change: Partial<RoundEntry>) => update(d => ({ ...d, rounds: d.rounds.map(r => (r.id === id ? { ...r, ...change } : r)) }));

  return (
    <div className="page tag-rounds">
      <div className="panel-head"><h2>What happened?</h2><StripKey /></div>
      <p className="muted">Tag rounds as you go, or all together after the match.</p>
      {list.map(r => (
        <div className={`tag-round ${r.id === open ? "open" : ""}`} key={r.id}>
          <button type="button" className="tag-head" aria-expanded={r.id === open} onClick={() => setPicked(r.id)}>
            <b className={r.won ? "good" : "bad"}>{r.won ? "Won" : "Lost"}</b>
            <span className={`side ${r.side === "CT" ? "ct" : "t"}`}>{r.side}</span>
            <span>Round {r.round}</span>
            <span className="row-text">{facts(r)}</span>
            {r.id !== open && <span className="row-text"><strong>{r.tags.join(", ")}</strong></span>}
          </button>
          {r.id === open && (
            <div className="tag-body">
              <div className="chips">{TAGS.map(t => (
                <button type="button" key={t} aria-pressed={r.tags.includes(t)} className={`chip ${GOOD_TAGS.includes(t) ? "good-tag" : "bad-tag"}`}
                  onClick={() => edit(r.id, { tags: r.tags.includes(t) ? r.tags.filter(x => x !== t) : [...r.tags, t] })}>{t}</button>
              ))}</div>
              <input aria-label={`Note for round ${r.round}`} maxLength={500} value={r.note} placeholder="Add a note" onFocus={() => setPicked(r.id)} onBlur={() => setPicked("")} onChange={e => edit(r.id, { note: e.target.value })} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Matches({ data, update }: { data: AppData; update: Update }) {
  if (!data.matches.length) return null;
  const remove = (id: string) => update(d => ({ ...d, matches: d.matches.filter(m => m.id !== id), rounds: d.rounds.filter(r => r.matchId !== id) }));
  return (
    <div className="page matches">
      <section className="panel">
        <h2>Tracked matches</h2>
        <div className="rows">
          {data.matches.slice(-20).reverse().map(m => (
            <div className="row match-row" key={m.id}>
              <b className={m.mine > m.theirs ? "good" : m.mine < m.theirs ? "bad" : ""}>{m.mine}:{m.theirs}</b>
              <span>{m.map}{m.practice && <span className="muted"> (practice)</span>}{!m.finished && <span className="muted"> (not finished)</span>}</span>
              <span className="row-text">{m.kills} kills, {m.deaths} deaths, {m.assists} assists</span>
              <span className="muted">{formatDate(m.date)}</span>
              <DeleteButton onDelete={() => remove(m.id)} />
            </div>
          ))}
        </div>
        <p className="muted small">Deleting a match also deletes its rounds.</p>
      </section>
    </div>
  );
}

function Connection({ link }: { link: LiveLink }) {
  const [error, setError] = useState("");
  return (
    <div className="page connection">
      <p className="muted">CS2 sends match data to this app only, through <span>{link.status!.config}</span></p>
      <button className="text-button" onClick={async () => setError((await link.disconnect()) ?? "")}>Disconnect CS2</button>
      {error && <p className="bad" role="alert">{error}</p>}
    </div>
  );
}
