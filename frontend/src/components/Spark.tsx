import { chartAnim } from "../motion";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";

let uid = 0;

/** Small filled sparkline. */
export function Spark({ data, k, height = 54, color = "var(--caramel)" }: { data: object[]; k: string; height?: number; color?: string }) {
  const id = `sp${uid++}`;
  if (data.length < 2) return <div style={{ height }} />;
  return (
    <div style={{ height, marginInline: -4 }} aria-hidden>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 4, bottom: 0, left: 0, right: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.35} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin - 0.2", "dataMax + 0.2"]} />
          <Area type="monotone" dataKey={k} stroke={color} strokeWidth={2.5} fill={`url(#${id})`} {...chartAnim()} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
