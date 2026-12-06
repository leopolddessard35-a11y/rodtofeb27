import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { LiftCard } from "../components/LiftCard";
import { useToast } from "../components/Toast";
import { MUSCLES, fmtDay, fmtNum } from "../format";

const SOURCE = { liftosaur: "Liftosaur", compensation: "Compensation", manual: "Manuel" } as const;

export function Training() {
  const qc = useQueryClient();
  const toast = useToast();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const workouts = useQuery({ queryKey: ["workouts"], queryFn: () => api.workouts(40) });
  const [muscle, setMuscle] = useState<(typeof MUSCLES)[number]["key"]>("pecs");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const del = useMutation({
    mutationFn: api.deleteWorkout,
    onSuccess: () => {
      qc.invalidateQueries();
      setConfirmId(null);
      toast({ text: "Séance supprimée" });
    },
  });
  const current = MUSCLES.find((m) => m.key === muscle)!;
  const hist = dash.data?.volume_history ?? [];

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">100 % haut du corps</div>
        <h1 className="large-title">Entraînement</h1>
      </header>

      <div className="grid">
        <section className="card span-2">
          <div className="card-title">Volume par semaine</div>
          <div className="segmented" role="group" aria-label="Groupe musculaire">
            {MUSCLES.map((m) => (
              <button key={m.key} aria-pressed={muscle === m.key} onClick={() => setMuscle(m.key)}>{m.label}</button>
            ))}
          </div>
          <div style={{ height: 200, marginTop: 14, marginLeft: -16 }}>
            <ResponsiveContainer>
              <BarChart data={hist} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <ReferenceArea y1={10} y2={20} fill="var(--green)" fillOpacity={0.1} />
                <XAxis dataKey="week_start" tickFormatter={(d) => fmtDay(d)} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                <YAxis width={40} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: "var(--fill)" }}
                  contentStyle={{ borderRadius: 14, border: "none", background: "var(--card)", boxShadow: "var(--shadow)" }}
                  labelFormatter={(d) => `Semaine du ${fmtDay(String(d))}`}
                  formatter={(v: number) => [`${fmtNum(v, 1)} séries`, current.label]}
                />
                <Bar dataKey={muscle} fill={current.color} radius={[8, 8, 8, 8]} maxBarSize={34} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="foot" style={{ margin: "6px 0 0" }}>Les séances de compensation comptent aussi. Zone verte : 10–20 séries.</p>
        </section>

        <h2 className="section-title span-2" style={{ margin: "8px 4px 0" }}>Exercices clés</h2>
        {dash.data?.key_lifts.map((l) => <LiftCard key={l.exercise} lift={l} />)}

        <div className="span-2">
          <div className="list-header">Dernières séances</div>
          <div className="list">
            {workouts.data?.length === 0 && (
              <div className="list-row"><span className="sub">Aucune séance pour l'instant. Importe ton export Liftosaur dans Réglages.</span></div>
            )}
            {workouts.data?.map((w) => (
              <div className="list-row" key={w.id}>
                <div className="grow">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="title">{fmtDay(w.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                    <span className={`chip ${w.source === "compensation" ? "orange" : "blue"}`}>{SOURCE[w.source]}</span>
                  </div>
                  <div className="foot ellipsis">
                    {w.label ? `${w.label} · ` : ""}
                    {w.exercises.map((e) => `${e.name} ${e.sets}×`).join(", ")}
                  </div>
                </div>
                {confirmId === w.id ? (
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn small danger" onClick={() => del.mutate(w.id)} disabled={del.isPending}>Supprimer</button>
                    <button className="btn small plain" onClick={() => setConfirmId(null)}>Garder</button>
                  </div>
                ) : (
                  <button className="btn small plain" aria-label={`Supprimer la séance du ${fmtDay(w.date)}`} onClick={() => setConfirmId(w.id)}>
                    <span className="foot">Retirer</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
