import { useState } from "react";
import { Trash2 } from "lucide-react";
import RatingChart from "./RatingChart";
import { AppData, formatDate, formatNumber, newId, ratingSummary, signed } from "./storage";

export default function RatingPage({ data, update }: { data: AppData; update: (d: AppData) => void }) {
  const [value, setValue] = useState("");
  const summary = ratingSummary(data);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const rating = Number(value);
    if (!rating) return;
    update({ ...data, ratings: [...data.ratings, { id: newId(), date: new Date().toISOString(), rating }] });
    setValue("");
  }

  return (
    <div className="content">
      <div className="page-heading"><div><div className="eyebrow">PREMIER RATING</div><h1>Rating progress</h1><p>After a match, type your new rating and press Add.</p></div></div>
      <section className="panel">
        <form className="inline-form" onSubmit={add}>
          <input aria-label="New Premier rating" placeholder={`New rating, for example ${summary.current}`} value={value} onChange={e => setValue(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" />
          <button className="primary-button" type="submit" disabled={!value}>Add rating</button>
        </form>
        <RatingChart entries={data.ratings} goal={data.goal} />
        <div className="summary-row">
          <span>Current <b>{formatNumber(summary.current)}</b></span>
          <span>Peak <b>{formatNumber(summary.peak)}</b></span>
          <span>Total change <b>{signed(summary.totalChange)}</b></span>
          <span>To goal <b>{formatNumber(summary.toGo)}</b></span>
        </div>
      </section>
      {data.ratings.length > 0 && (
        <section className="panel list-panel">
          <div className="panel-title"><h3>History</h3></div>
          {data.ratings.map((entry, i) => {
            const change = i ? entry.rating - data.ratings[i - 1].rating : 0;
            return (
              <div className="row" key={entry.id}>
                <span>{formatDate(entry.date)}</span>
                <b>{formatNumber(entry.rating)}</b>
                <span className={change > 0 ? "good" : change < 0 ? "bad" : "muted"}>{i ? signed(change) : "Start"}</span>
                <DeleteButton onDelete={() => update({ ...data, ratings: data.ratings.filter(r => r.id !== entry.id) })} />
              </div>
            );
          }).reverse()}
        </section>
      )}
    </div>
  );
}

// Needs two clicks, so one accidental click never deletes anything.
export function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className={`delete-button ${armed ? "armed" : ""}`} aria-label={armed ? "Confirm delete" : "Delete"}
      onClick={() => armed ? onDelete() : setArmed(true)} onBlur={() => setArmed(false)} onMouseLeave={() => setArmed(false)}>
      {armed ? "Click again" : <Trash2 size={13} />}
    </button>
  );
}
