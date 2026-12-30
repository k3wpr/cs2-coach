import { useEffect, useState } from "react";
import { formatNumber } from "./storage";
import { TIER_SIZE, tierIndex, TIERS } from "./tiers";

// Every Premier colour tier side by side. The one you are in opens wide so small gains are visible.
export default function RatingLadder({ rating, goal }: { rating: number; goal: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 80); return () => clearTimeout(t); }, []);
  const current = tierIndex(rating);
  const goalTier = tierIndex(goal);
  const within = (n: number, i: number) => Math.max(0, Math.min(100, ((n - i * TIER_SIZE) / TIER_SIZE) * 100));

  return (
    <div className="ladder" role="img" aria-label={`${formatNumber(rating)} is in the ${TIERS[current].name} tier. Target ${formatNumber(goal)}.`}>
      {TIERS.map((t, i) => (
        <div key={t.min} className={`rung ${i === current ? "here" : ""}`} style={{ "--c": t.color } as React.CSSProperties}>
          <div className="rung-bar"><i style={{ width: on ? `${within(rating, i)}%` : 0, transitionDelay: on ? `${i * 70}ms` : "0ms" }} /></div>
          {i === goalTier && goal > 0 && (
            <div className={`rung-goal ${i > 4 || within(goal, i) > 70 ? "left" : ""}`} style={{ left: `${within(goal, i)}%` }}>
              <span>Target {formatNumber(goal)}</span>
            </div>
          )}
          <span className="rung-label">{i ? (i === current ? formatNumber(t.min) : `${t.min / 1000}k`) : "0"}</span>
        </div>
      ))}
    </div>
  );
}
