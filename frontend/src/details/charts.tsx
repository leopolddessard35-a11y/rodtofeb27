import { ResponsiveContainer } from "recharts";

export const tooltipStyle = {
  contentStyle: { borderRadius: 14, border: "none", background: "var(--hero)", color: "var(--hero-ink)", fontSize: 13 },
  itemStyle: { color: "var(--hero-ink)" },
  labelStyle: { color: "var(--hero-ink-2)" },
  cursor: { fill: "var(--line)" },
};

export function ChartBox({ height = 200, children }: { height?: number; children: React.ReactElement }) {
  return (
    <div style={{ height, marginLeft: -10 }}>
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  );
}
