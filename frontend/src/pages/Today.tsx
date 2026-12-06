import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Line, LineChart, ReferenceLine, ResponsiveContainer, YAxis } from "recharts";
import { api } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { RecommendationCard } from "../components/RecommendationCard";
import { Ring } from "../components/Ring";
import { fmtLongToday, fmtNum, fmtSigned } from "../format";

const ACTIONABLE = ["increase", "decrease", "consolidate"];

export function Today() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [sheet, setSheet] = useState(false);

  if (q.isError) {
    return (
      <div className="glass card">
        <strong>App injoignable</strong>
        <p className="sub">Vérifie que le Mac est allumé et sur le même Wi-Fi.</p>
        <button className="btn" onClick={() => q.refetch()}>Réessayer</button>
      </div>
    );
  }
  const d = q.data;
  if (!d) return <div className="grid one"><div className="skeleton" /><div className="skeleton" /></div>;

  const weeks = d.consistency;
  const sessions = weeks.weeks[weeks.weeks.length - 1]?.sessions ?? 0;
  const start = weeks.weeks[0]?.start;
  const span = start ? (Date.parse(d.goal_date) - Date.parse(start)) / 864e5 : 1;
  const elapsed = Math.max(0.03, 1 - d.days_left / span);
  const trend = d.weight.points.slice(-28);
  const palier = d.weight.palier;

  return (
    <div className="narrow">
      <header className="page-head">
        <div className="eyebrow">{fmtLongToday(d.today)}</div>
        <h1 className="large-title">Aujourd'hui</h1>
      </header>

      <div className="grid">
        <section className="glass hero span-2">
          <Ring value={elapsed} max={1} size={132} stroke={13}>
            <div>
              <div className="big" style={{ fontSize: 34 }}>J−{d.days_left}</div>
              <div className="sub" style={{ fontSize: 13 }}>février</div>
            </div>
          </Ring>
          <div className="stack" style={{ gap: 16 }}>
            <div className="checks" aria-label="Séances de la semaine">
              {[0, 1].map((i) => (
                <div key={i} className={`check ${sessions > i ? "done" : ""}`}>
                  <span className="mark" aria-hidden>{sessions > i ? "✓" : ""}</span>
                  Séance {i + 1}
                </div>
              ))}
            </div>
            <div className="sub">{weeks.held_count}/{weeks.total} semaines tenues</div>
          </div>
        </section>

        <section className="glass card">
          <div className="card-title">
            Poids
            <span className="spacer" />
            {d.weight.slope_kg_per_week != null && <span className="chip purple">{fmtSigned(d.weight.slope_kg_per_week)} kg/sem</span>}
          </div>
          <div className="row between" style={{ alignItems: "flex-end" }}>
            <div>
              <span className="big">{fmtNum(d.weight.trend, 1)}</span><span className="unit">kg</span>
              {palier && <div className="sub" style={{ marginTop: 6 }}>Palier {fmtNum(palier.level_kg, 1)} kg tenu</div>}
            </div>
            {trend.length > 1 && (
              <div style={{ width: "48%", height: 64 }} aria-hidden>
                <ResponsiveContainer>
                  <LineChart data={trend}>
                    <YAxis hide domain={["dataMin - 0.3", "dataMax + 0.3"]} />
                    {palier && <ReferenceLine y={palier.level_kg} stroke="rgba(255,255,255,.35)" strokeDasharray="4 4" />}
                    <Line type="monotone" dataKey="trend" stroke="var(--green)" strokeWidth={3} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        {ACTIONABLE.includes(d.recommendation.kind) && <RecommendationCard rec={d.recommendation} />}

        <button className="glass cta span-2" onClick={() => setSheet(true)}>
          <span aria-hidden>⚡️</span> Séance express
        </button>
      </div>

      {sheet && <CompensationSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
