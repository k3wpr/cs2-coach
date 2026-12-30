import { useEffect, useRef, useState } from "react";
import { formatNumber } from "./storage";

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Each digit is a reel of 0-9 that rolls to its new value.
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    const t = setTimeout(() => setShown(value), 60);
    return () => clearTimeout(t);
  }, [value]);

  const chars = formatNumber(value).split("");
  const digits = String(shown).padStart(String(value).length, "0").slice(-String(value).length);
  let d = 0;
  return (
    <span className="roll">
      <span className="sr-only">{formatNumber(value)}</span>
      <span aria-hidden="true" className="roll-row">
        {chars.map((c, i) => {
          const key = chars.length - i; // counted from the right, so reels keep their place
          if (!/\d/.test(c)) return <span key={key} className="roll-sep">{c}</span>;
          const n = Number(digits[d++]);
          return (
            <span key={key} className="reel">
              <span className="reel-strip" style={{ transform: `translateY(${-n * 10}%)`, transitionDelay: `${i * 45}ms` }}>
                {Array.from({ length: 10 }, (_, k) => <span key={k}>{k}</span>)}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

// A crosshair that opens while you move and settles when you stop, like in game.
export function useCrosshair() {
  const area = useRef<HTMLElement>(null);
  const hair = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = area.current, h = hair.current;
    if (!el || !h || reducedMotion()) return;
    let spread = 0, kick = 0, x = 0, y = 0, frame = 0;

    const draw = () => {
      spread *= 0.86;
      kick *= 0.82;
      h.style.transform = `translate(${x}px, ${y - kick}px)`;
      h.style.setProperty("--gap", `${5 + spread}px`);
      frame = spread > 0.1 || kick > 0.1 ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => {
      const overControl = (e.target as Element).closest("form, button, input");
      const on = e.pointerType === "mouse" && !overControl;
      el.classList.toggle("aiming", on);
      const box = el.getBoundingClientRect();
      x = e.clientX - box.left;
      y = e.clientY - box.top;
      spread = Math.min(24, spread + Math.hypot(e.movementX, e.movementY) * 0.22);
      wake();
    };
    const shoot = () => {
      if (!el.classList.contains("aiming")) return;
      spread = Math.min(30, spread + 14);
      kick = 12;
      wake();
    };
    const leave = () => el.classList.remove("aiming");

    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", shoot);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", shoot);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  return { area, hair: <div className="crosshair" ref={hair} aria-hidden="true"><i /><i /><i /><i /></div> };
}

// Stops looping animation while the app is in the background, so it costs nothing while you play.
export function usePauseInBackground() {
  useEffect(() => {
    const set = (e: Event) => document.documentElement.classList.toggle("paused", document.hidden || e.type === "blur");
    window.addEventListener("focus", set);
    window.addEventListener("blur", set);
    document.addEventListener("visibilitychange", set);
    return () => {
      window.removeEventListener("focus", set);
      window.removeEventListener("blur", set);
      document.removeEventListener("visibilitychange", set);
    };
  }, []);
}
