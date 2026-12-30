import { formatDate, formatNumber, RatingEntry } from "./storage";

export default function RatingChart({ entries, goal }: { entries: RatingEntry[]; goal: number }) {
  if (!entries.length) return <p className="hint">Add your rating on the Rating page to start your chart.</p>;

  const shown = entries.slice(-30);
  const values = [...shown.map(e => e.rating), goal];
  const pad = Math.max(100, (Math.max(...values) - Math.min(...values)) * 0.1);
  const low = Math.min(...values) - pad;
  const high = Math.max(...values) + pad;
  const x = (i: number) => shown.length === 1 ? 350 : 60 + (i / (shown.length - 1)) * 620;
  const y = (v: number) => 15 + (1 - (v - low) / (high - low)) * 160;

  return (
    <svg className="chart" viewBox="0 0 700 205" role="img" aria-label="Premier rating history">
      <line className="goal-line" x1="60" x2="680" y1={y(goal)} y2={y(goal)} />
      <text x="680" y={y(goal) - 6} textAnchor="end">Goal {formatNumber(goal)}</text>
      <text x="0" y={y(high - pad) + 3}>{formatNumber(Math.max(...values))}</text>
      <text x="0" y={y(low + pad) + 3}>{formatNumber(Math.min(...values))}</text>
      <polyline points={shown.map((e, i) => `${x(i)},${y(e.rating)}`).join(" ")} />
      {shown.map((e, i) => (
        <circle key={e.id} cx={x(i)} cy={y(e.rating)} r="4"><title>{`${formatDate(e.date)}: ${formatNumber(e.rating)}`}</title></circle>
      ))}
      <text x={x(0)} y="200" textAnchor="middle">{formatDate(shown[0].date)}</text>
      {shown.length > 1 && <text x="680" y="200" textAnchor="end">{formatDate(shown[shown.length - 1].date)}</text>}
    </svg>
  );
}
