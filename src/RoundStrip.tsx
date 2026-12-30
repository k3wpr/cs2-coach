import { RoundEntry } from "./storage";

// Rounds in order: up is a win, down is a loss, colour is the side you played.
export default function RoundStrip({ rounds, slots = 0 }: { rounds: RoundEntry[]; slots?: number }) {
  const wins = rounds.filter(r => r.won).length;
  return (
    <div className="strip" role="img" aria-label={`${wins} rounds won, ${rounds.length - wins} lost`}>
      {rounds.map((r, i) => (
        <div key={r.id} className={`cell ${r.won ? "won" : "lost"} ${r.side === "CT" ? "ct" : "t"}`} style={{ "--i": i } as React.CSSProperties}
          title={`${r.map}, round ${r.round}, ${r.side}: ${r.won ? "won" : "lost"}${r.tags.length ? `. ${r.tags.join(", ")}` : ""}`}><i /></div>
      ))}
      {Array.from({ length: Math.max(0, slots - rounds.length) }, (_, i) => <div key={`e${i}`} className="cell empty" />)}
    </div>
  );
}

export const StripKey = () => (
  <div className="strip-key"><span className="ct">CT side</span><span className="t">T side</span><span>Up is a win, down is a loss</span></div>
);
