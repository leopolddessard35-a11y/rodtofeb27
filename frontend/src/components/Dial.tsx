import { useEffect, useState } from "react";
import { reducedMotion } from "../motion";

interface Props {
  value: number; // 0..1
  size?: number;
  ticks?: number;
  onDark?: boolean;
  children?: React.ReactNode;
}

/** Tick-mark gauge (240° sweep). Filled ticks light up one after another on first show. */
export function Dial({ value, size = 220, ticks = 44, onDark, children }: Props) {
  const [lit, setLit] = useState(reducedMotion());
  useEffect(() => {
    const id = requestAnimationFrame(() => setLit(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const c = size / 2;
  const r1 = c - 6;
  const r2 = c - 30;
  const start = 150;
  const sweep = 240;
  const filled = Math.round(Math.max(0, Math.min(1, value)) * ticks);
  const off = onDark ? "var(--hero-ink-3)" : "var(--ink-3)";
  const lines = Array.from({ length: ticks + 1 }, (_, i) => {
    const a = ((start + (sweep * i) / ticks) * Math.PI) / 180;
    const on = lit && i <= filled && filled > 0;
    const long = i === filled && filled > 0;
    const r = long && lit ? r2 - 8 : r2;
    return (
      <line
        key={i}
        x1={c + Math.cos(a) * r1} y1={c + Math.sin(a) * r1}
        x2={c + Math.cos(a) * r} y2={c + Math.sin(a) * r}
        strokeWidth={4} strokeLinecap="round"
        style={{
          stroke: on ? "var(--accent)" : off,
          strokeOpacity: on ? 0.45 + (0.55 * i) / Math.max(1, filled) : 1,
          transition: "stroke .25s ease-out, stroke-opacity .25s ease-out",
          transitionDelay: `${120 + i * 16}ms`,
        }}
      />
    );
  });
  return (
    <div className="dial" style={{ position: "relative", width: size, maxWidth: "100%", aspectRatio: "1 / 0.86", marginInline: "auto" }}>
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" aria-hidden style={{ position: "absolute", top: 0, left: 0 }}>{lines}</svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", paddingTop: size * 0.06 }}>
        {children}
      </div>
    </div>
  );
}
