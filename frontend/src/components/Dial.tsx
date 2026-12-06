interface Props {
  value: number; // 0..1
  size?: number;
  ticks?: number;
  onDark?: boolean;
  children?: React.ReactNode;
}

/** Tick-mark gauge (240° sweep), filled ticks in the accent colour. */
export function Dial({ value, size = 220, ticks = 44, onDark, children }: Props) {
  const c = size / 2;
  const r1 = c - 6;
  const r2 = c - 30;
  const start = 150;
  const sweep = 240;
  const filled = Math.round(Math.max(0, Math.min(1, value)) * ticks);
  const lines = Array.from({ length: ticks + 1 }, (_, i) => {
    const a = ((start + (sweep * i) / ticks) * Math.PI) / 180;
    const on = i <= filled && filled > 0;
    const long = on && i === filled;
    return (
      <line
        key={i}
        x1={c + Math.cos(a) * r1} y1={c + Math.sin(a) * r1}
        x2={c + Math.cos(a) * (long ? r2 - 8 : r2)} y2={c + Math.sin(a) * (long ? r2 - 8 : r2)}
        stroke={on ? "var(--accent)" : onDark ? "var(--hero-ink-3)" : "var(--ink-3)"}
        strokeOpacity={on ? 0.45 + (0.55 * i) / Math.max(1, filled) : 1}
        strokeWidth={4} strokeLinecap="round"
      />
    );
  });
  return (
    <div style={{ position: "relative", width: size, height: size * 0.86, margin: "0 auto" }}>
      <svg width={size} height={size} aria-hidden style={{ position: "absolute", top: 0, left: 0 }}>{lines}</svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", paddingTop: size * 0.06 }}>
        {children}
      </div>
    </div>
  );
}
