import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { DeleteButton } from "./RatingPage";
import RoundStrip, { StripKey } from "./RoundStrip";
import { AppData, formatDate, GOOD_TAGS, MAPS, newId, RoundEntry, TAGS, Update } from "./storage";

// The rounds of the match being logged: walk back until the round number stops going down.
function currentMatch(rounds: RoundEntry[], next: number) {
  let i = rounds.length - 1;
  if (i < 0 || rounds[i].round >= next) return [];
  while (i > 0 && rounds[i - 1].round < rounds[i].round && rounds[i - 1].map === rounds[i].map) i--;
  return rounds.slice(i);
}

export default function JournalPage({ data, update }: { data: AppData; update: Update }) {
  const last = data.rounds[data.rounds.length - 1];
  const [map, setMap] = useState(last?.map ?? data.mainMap);
  const [round, setRound] = useState(last ? last.round + 1 : 1);
  const [side, setSide] = useState<"CT" | "T">(last?.side ?? "CT");
  const [won, setWon] = useState<boolean | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(0);
  const [leaving, setLeaving] = useState("");

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(0), 1500);
    return () => clearTimeout(t);
  }, [saved]);

  function clear() { setWon(null); setTags([]); setNote(""); }
  function save() {
    if (won === null) return;
    const entry: RoundEntry = { id: newId(), date: new Date().toISOString(), map, round, side, won, tags, note: note.trim() };
    update(d => ({ ...d, rounds: [...d.rounds, entry] }));
    setSaved(round);
    setRound(round + 1);
    clear();
  }
  function remove(id: string) {
    setLeaving(id);
    setTimeout(() => { update(d => ({ ...d, rounds: d.rounds.filter(x => x.id !== id) })); setLeaving(""); }, 220);
  }

  const match = currentMatch(data.rounds, round);
  const wins = match.filter(r => r.won).length;

  return (
    <div className="page">
      <header className="page-head">
        <div><h1>Round {round}</h1><p>Log a round by hand. Matches tracked on the Live page appear below on their own.</p></div>
        <button type="button" className="button" onClick={() => { setRound(1); clear(); }}><span>New match</span></button>
      </header>

      <section className="match">
        <div className="match-score" aria-label={`Score ${wins} to ${match.length - wins}`}><b key={`w${wins}`}>{wins}</b><span>:</span><b key={`l${match.length - wins}`}>{match.length - wins}</b></div>
        <RoundStrip rounds={match} slots={24} />
      </section>

      <section className="log">
        <div className="group"><span className="label">Map</span>
          <div className="chips">{MAPS.map(m => <button type="button" key={m} aria-pressed={map === m} className="chip" onClick={() => setMap(m)}>{m}</button>)}</div>
        </div>
        <div className="log-row">
          <div className="group"><span className="label">Side</span>
            <div className={`sides ${side}`}><i className="thumb" />{(["CT", "T"] as const).map(s => <button type="button" key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{s}</button>)}</div>
          </div>
          <div className="group grow"><span className="label">Result</span>
            <div className="results">
              <button type="button" aria-pressed={won === true} className="result win" onClick={() => setWon(true)}><span>Won</span></button>
              <button type="button" aria-pressed={won === false} className="result loss" onClick={() => setWon(false)}><span>Lost</span></button>
            </div>
          </div>
          <label className="group"><span className="label">Round number</span><input type="number" min={1} value={round} onChange={e => setRound(Math.max(1, Math.floor(Number(e.target.value)) || 1))} /></label>
        </div>
        <div className="group"><span className="label">What happened? <em>Optional</em></span>
          <div className="chips">{TAGS.map(t => <button type="button" key={t} aria-pressed={tags.includes(t)} className={`chip ${GOOD_TAGS.includes(t) ? "good-tag" : "bad-tag"}`} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>{t}</button>)}</div>
        </div>
        <label className="group"><span className="label">Note <em>Optional</em></span><textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="What will you do differently next round?" /></label>
        <button type="button" className={`button primary save ${saved ? "saved" : ""}`} disabled={won === null && !saved} onClick={save}>
          <span role="status">{saved ? <><Check size={18} /> Round {saved} saved</> : "Save round"}</span>
        </button>
      </section>

      <section className="panel spaced">
        <div className="panel-head"><h2>Saved rounds</h2><StripKey /></div>
        {!data.rounds.length && <p className="empty">Rounds you save appear here and in the strip above.</p>}
        <div className="rows">
          {data.rounds.slice(-50).reverse().map(r => (
            <div className={`row round-row ${leaving === r.id ? "leaving" : ""}`} key={r.id}>
              <b className={r.won ? "good" : "bad"}>{r.won ? "Won" : "Lost"}</b>
              <span className={`side ${r.side === "CT" ? "ct" : "t"}`}>{r.side}</span>
              <span>{r.map}, round {r.round}</span>
              <span className="row-text">{r.tags.length > 0 && <strong>{r.tags.join(", ")}{r.note ? ". " : ""}</strong>}{r.note}</span>
              <span className="muted">{formatDate(r.date)}</span>
              <DeleteButton onDelete={() => remove(r.id)} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
