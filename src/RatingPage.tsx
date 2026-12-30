import { useState } from "react";
import { Trash2 } from "lucide-react";
import { RollingNumber } from "./motion";
import RatingChart from "./RatingChart";
import RatingLadder from "./RatingLadder";
import { AppData, formatDate, formatNumber, ratingSummary, signed } from "./storage";

export function RatingForm({ addRating, placeholder, id }: { addRating: (n: number) => void; placeholder: number; id: string }) {
  const [value, setValue] = useState("");
  function add(e: React.FormEvent) {
    e.preventDefault();
    const rating = Number(value);
    if (!rating) return;
    addRating(rating);
    setValue("");
  }
  return (
    <form className="rating-form" onSubmit={add}>
      <label htmlFor={id}>New rating after your match</label>
      <div>
        <input id={id} autoComplete="off" placeholder={String(placeholder)} value={value} onChange={e => setValue(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" />
        <button className="button primary" type="submit" disabled={!Number(value)}><span>Add rating</span></button>
      </div>
    </form>
  );
}

export default function RatingPage({ data, update, addRating }: { data: AppData; update: (d: AppData) => void; addRating: (n: number) => void }) {
  const s = ratingSummary(data);
  const [leaving, setLeaving] = useState("");

  function remove(id: string) {
    setLeaving(id);
    setTimeout(() => { update({ ...data, ratings: data.ratings.filter(r => r.id !== id) }); setLeaving(""); }, 220);
  }

  return (
    <div className="page">
      <header className="page-head">
        <div><h1>Rating</h1><p>Add your new Premier rating after each match.</p></div>
        <RatingForm id="rating-new" addRating={addRating} placeholder={s.current} />
      </header>

      <dl className="figures">
        <div className="main"><dt>Current</dt><dd><RollingNumber value={s.current} /></dd></div>
        <div><dt>Peak</dt><dd>{formatNumber(s.peak)}</dd></div>
        <div><dt>Total change</dt><dd className={s.totalChange > 0 ? "good" : s.totalChange < 0 ? "bad" : ""}>{signed(s.totalChange)}</dd></div>
        <div><dt>To target</dt><dd>{s.toGo ? formatNumber(s.toGo) : "Reached"}</dd></div>
      </dl>
      <RatingLadder rating={s.current} goal={data.goal} />

      <section className="panel spaced">
        <h2>History</h2>
        {data.ratings.length ? <RatingChart entries={data.ratings} goal={data.goal} />
          : <p className="empty">Your chart starts with the first rating you add above.</p>}
        {data.ratings.length > 0 && (
          <div className="rows">
            {data.ratings.map((entry, i) => {
              const change = i ? entry.rating - data.ratings[i - 1].rating : 0;
              return (
                <div className={`row rating-row ${leaving === entry.id ? "leaving" : ""}`} key={entry.id}>
                  <span className="muted">{formatDate(entry.date)}</span>
                  <b>{formatNumber(entry.rating)}</b>
                  <span className={change > 0 ? "good" : change < 0 ? "bad" : "muted"}>{i ? signed(change) : "First entry"}</span>
                  <DeleteButton onDelete={() => remove(entry.id)} />
                </div>
              );
            }).reverse()}
          </div>
        )}
      </section>
    </div>
  );
}

// Needs two clicks, so one accidental click never deletes anything.
export function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className={`delete-button ${armed ? "armed" : ""}`} aria-label={armed ? "Confirm delete" : "Delete"}
      onClick={() => armed ? onDelete() : setArmed(true)} onBlur={() => setArmed(false)} onMouseLeave={() => setArmed(false)}>
      {armed ? "Click again to delete" : <Trash2 size={16} />}
    </button>
  );
}
