import { useEffect, useRef, useState } from "react";
import { formatDate, formatNumber, RatingEntry, signed } from "./storage";
import { tierOf } from "./tiers";

const H = 250, L = 58, R = 16, T = 22, B = 30;

function steps(low: number, high: number) {
  const step = [50, 100, 250, 500, 1000, 2500, 5000, 10000].find(s => (high - low) / s <= 7) ?? 20000;
  const out: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) out.push(v);
  return out;
}

export default function RatingChart({ entries, goal }: { entries: RatingEntry[]; goal: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shown = entries.slice(-30);
  const values = [...shown.map(e => e.rating), goal];
  const pad = Math.max(100, (Math.max(...values) - Math.min(...values)) * 0.12);
  const low = Math.max(0, Math.min(...values) - pad);
  const high = Math.max(...values) + pad;
  const x = (i: number) => shown.length < 2 ? (L + w - R) / 2 : L + (i / (shown.length - 1)) * (w - L - R);
  const y = (v: number) => T + (1 - (v - low) / (high - low)) * (H - T - B);
  const line = shown.map((e, i) => `${i ? "L" : "M"}${x(i)},${y(e.rating)}`).join("");
  const last = shown.length - 1;
  const tip = hover === null ? null : shown[hover];

  function track(e: React.PointerEvent) {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setHover(shown.length < 2 ? 0 : Math.max(0, Math.min(last, Math.round(((px - L) / (w - L - R)) * last))));
  }

  return (
    <div className="chart" ref={box} onPointerMove={shown.length ? track : undefined} onPointerLeave={() => setHover(null)}>
      {w > 0 && shown.length > 0 && (
        <svg width={w} height={H} role="img" aria-label={`Premier rating history, ${shown.length} entries, now ${formatNumber(shown[last].rating)}`} key={shown[last].id}>
          {steps(low, high).map(v => (
            <g key={v}><line className="grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text x={L - 10} y={y(v) + 4} textAnchor="end">{formatNumber(v)}</text></g>
          ))}
          <line className="goal-line" x1={L} x2={w - R} y1={y(goal)} y2={y(goal)} />
          <text className="goal-text" x={L + 6} y={y(goal) - 7}>Target {formatNumber(goal)}</text>
          {shown.length > 1 && <path className="area" d={`${line}L${x(last)},${H - B}L${x(0)},${H - B}Z`} />}
          <path className="line" d={line} pathLength={1} />
          {shown.map((e, i) => (
            <circle key={e.id} className={i === last ? "dot last" : "dot"} cx={x(i)} cy={y(e.rating)} r={i === hover ? 6 : i === last ? 5 : 3}
              fill={tierOf(e.rating).color} style={{ animationDelay: `${150 + (i / Math.max(1, last)) * 850}ms` }} />
          ))}
          <text x={x(0)} y={H - 6} textAnchor={shown.length > 1 ? "start" : "middle"}>{formatDate(shown[0].date)}</text>
          {last > 0 && <text x={w - R} y={H - 6} textAnchor="end">{formatDate(shown[last].date)}</text>}
          {hover !== null && tip && <line className="hover-line" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
        </svg>
      )}
      {hover !== null && tip && (
        <div className="tip" style={{ left: Math.max(70, Math.min(w - 70, x(hover))), top: Math.max(0, y(tip.rating) - 66) }}>
          <b>{formatNumber(tip.rating)}</b>
          <span>{formatDate(tip.date)}{hover > 0 ? `, ${signed(tip.rating - shown[hover - 1].rating)}` : ""}</span>
        </div>
      )}
    </div>
  );
}
