import { ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "../api";
import { fmtDay, fmtNum } from "../format";

type W = Dashboard["weight"];

export function WeightChart({ weight, height = 190, days = 70 }: { weight: W; height?: number; days?: number }) {
  const pts = weight.points.slice(-days);
  if (pts.length < 2) {
    return <p className="sub">La courbe apparaîtra après quelques pesées Garmin.</p>;
  }
  const vals = pts.flatMap((p) => [p.trend, p.weight ?? p.trend]);
  if (weight.palier) vals.push(weight.palier.level_kg);
  const min = Math.floor(Math.min(...vals) * 2) / 2 - 0.5;
  const max = Math.ceil(Math.max(...vals) * 2) / 2 + 0.5;
  return (
    <div style={{ height, marginLeft: -12 }}>
      <ResponsiveContainer>
        <ComposedChart data={pts} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis
            dataKey="date" tickFormatter={(d) => fmtDay(d)} tickLine={false} axisLine={false}
            minTickGap={40} tick={{ fontSize: 12 }}
          />
          <YAxis
            domain={[min, max]} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 12 }}
            tickFormatter={(v) => fmtNum(v, 1)}
          />
          <Tooltip
            contentStyle={{ borderRadius: 14, border: "none", background: "var(--card)", boxShadow: "var(--shadow)" }}
            labelFormatter={(d) => fmtDay(String(d), { weekday: "long", day: "numeric", month: "long" })}
            formatter={(v: number, name) => [`${fmtNum(v, 1)} kg`, name === "trend" ? "Tendance" : "Pesée"]}
          />
          {weight.palier && (
            <ReferenceLine
              y={weight.palier.level_kg} stroke="var(--green)" strokeDasharray="5 5"
              label={{ value: `Palier ${fmtNum(weight.palier.level_kg, 1)}`, position: "insideBottomLeft", fill: "var(--green)", fontSize: 12 }}
            />
          )}
          <Scatter dataKey="weight" fill="var(--label-3)" shape={(p: { cx?: number; cy?: number }) =>
            p.cx == null || p.cy == null ? <g /> : <circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--label-3)" />} isAnimationActive={false} />
          <Line
            type="monotone" dataKey="trend" stroke="var(--blue)" strokeWidth={3.5} dot={false}
            activeDot={{ r: 5 }} isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
