import { useState } from "react";
import { DeleteButton } from "./RatingPage";
import { AppData, formatDate, MAPS, newId, TAGS } from "./storage";

export default function JournalPage({ data, update }: { data: AppData; update: (d: AppData) => void }) {
  const last = data.rounds[data.rounds.length - 1];
  const [map, setMap] = useState(last?.map ?? data.mainMap);
  const [round, setRound] = useState(last ? last.round + 1 : 1);
  const [side, setSide] = useState<"CT" | "T">(last?.side ?? "CT");
  const [won, setWon] = useState<boolean | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState("");

  function save() {
    if (won === null) return;
    update({ ...data, rounds: [...data.rounds, { id: newId(), date: new Date().toISOString(), map, round, side, won, tags, note: note.trim() }] });
    setRound(round + 1);
    setWon(null);
    setTags([]);
    setNote("");
  }

  const pick = (on: boolean) => `choice ${on ? "selected" : ""}`;

  return (
    <div className="content">
      <div className="page-heading"><div><div className="eyebrow">ROUND JOURNAL</div><h1>How did that round go?</h1><p>Pick Won or Lost, add anything you noticed, then Save round.</p></div></div>
      <section className="panel journal-form">
        <div className="field-row">
          <label>Map<select value={map} onChange={e => setMap(e.target.value)}>{MAPS.map(m => <option key={m}>{m}</option>)}</select></label>
          <label>Round<input type="number" min={1} value={round} onChange={e => setRound(Math.max(1, Math.floor(Number(e.target.value)) || 1))} /></label>
          <div className="choice-group"><span>Side</span><div>{(["CT", "T"] as const).map(s => <button type="button" key={s} aria-pressed={side === s} className={pick(side === s)} onClick={() => setSide(s)}>{s}</button>)}</div></div>
          <div className="choice-group"><span>Result</span><div>{[true, false].map(r => <button type="button" key={String(r)} aria-pressed={won === r} className={pick(won === r)} onClick={() => setWon(r)}>{r ? "Won" : "Lost"}</button>)}</div></div>
        </div>
        <div className="choice-group"><span>What happened? (optional)</span><div>{TAGS.map(t => <button type="button" key={t} aria-pressed={tags.includes(t)} className={pick(tags.includes(t))} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>{t}</button>)}</div></div>
        <label>Note (optional)<textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="What will you do differently next round?" /></label>
        <div className="form-actions">
          <button type="button" className="primary-button" disabled={won === null} onClick={save}>Save round</button>
          <button type="button" className="outline-button" onClick={() => { setRound(1); setWon(null); setTags([]); setNote(""); }}>New match</button>
        </div>
      </section>
      <section className="panel list-panel">
        <div className="panel-title"><h3>Saved rounds</h3><span className="muted small">{data.rounds.length} total</span></div>
        {!data.rounds.length && <p className="hint">Nothing saved yet.</p>}
        {data.rounds.slice(-50).reverse().map(r => (
          <div className="row round-row" key={r.id}>
            <span>{formatDate(r.date)} · {r.map} · R{r.round} · {r.side}</span>
            <b className={r.won ? "good" : "bad"}>{r.won ? "Won" : "Lost"}</b>
            <span className="row-text">{[r.tags.join(", "), r.note].filter(Boolean).join(" — ")}</span>
            <DeleteButton onDelete={() => update({ ...data, rounds: data.rounds.filter(x => x.id !== r.id) })} />
          </div>
        ))}
      </section>
    </div>
  );
}
