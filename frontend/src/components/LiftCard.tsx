import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import type { KeyLift } from "../api";
import { fmtDay, fmtNum, fmtSigned } from "../format";

export function LiftCard({ lift }: { lift: KeyLift }) {
  const s = lift.sessions;
  const last = s[s.length - 1];
  const first = s[0];
  const delta = last && first && s.length > 1 ? ((last.e1rm - first.e1rm) / first.e1rm) * 100 : null;
  return (
    <div className="card">
      <div className="card-title">
        <span className="ellipsis">{lift.label}</span>
        <span className="spacer" />
        {lift.stalled ? <span className="chip orange">Plateau</span> : delta != null && delta > 0 ? (
          <span className="chip">{fmtSigned(delta, 0)} %</span>
        ) : null}
      </div>
      {last ? (
        <>
          <div className="row between">
            <div>
              <span className="big-number" style={{ fontSize: 30 }}>
                {last.best_set.weight_kg ? fmtNum(last.best_set.weight_kg, last.best_set.weight_kg % 1 ? 1 : 0) : "PDC"}
              </span>
              <span className="unit">{last.best_set.weight_kg ? "kg" : ""} × {last.best_set.reps}</span>
              <div className="foot">Meilleure série · {fmtDay(last.date)}</div>
            </div>
            <div style={{ width: "45%", height: 54 }}>
              <ResponsiveContainer>
                <LineChart data={s}>
                  <YAxis hide domain={["dataMin - 1", "dataMax + 1"]} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: "none", background: "var(--card)", boxShadow: "var(--shadow)", fontSize: 13 }}
                    labelFormatter={() => ""}
                    formatter={(v: number) => [`${fmtNum(v, 1)} kg`, "1RM estimé"]}
                  />
                  <Line type="monotone" dataKey="e1rm" stroke={lift.stalled ? "var(--orange)" : "var(--green)"} strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      ) : (
        <p className="sub" style={{ margin: 0 }}>Pas encore de séance importée pour cet exercice.</p>
      )}
    </div>
  );
}
