import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import type { KeyLift } from "../api";
import { useToast } from "../components/Toast";
import { VolumeBars } from "../components/VolumeBars";
import { fmtDay, fmtNum } from "../format";

function liftChip(l: KeyLift) {
  const s = l.sessions;
  if (l.stalled) return <span className="chip orange">Plateau</span>;
  if (s.length > 1 && s[s.length - 1].e1rm > s[0].e1rm) return <span className="chip">↑</span>;
  return null;
}

export function Training() {
  const qc = useQueryClient();
  const toast = useToast();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const workouts = useQuery({ queryKey: ["workouts"], queryFn: () => api.workouts(40) });
  const [all, setAll] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const del = useMutation({
    mutationFn: api.deleteWorkout,
    onSuccess: () => {
      qc.invalidateQueries();
      setConfirmId(null);
      toast({ text: "Séance retirée" });
    },
  });
  const list = (workouts.data ?? []).slice(0, all ? 40 : 5);

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Cette semaine</div>
        <h1 className="large-title">Entraînement</h1>
      </header>

      <div className="grid">
        <section className="glass card">
          <div className="card-title">Séries par muscle</div>
          {dash.data ? <VolumeBars volume={dash.data.volume_week} /> : <div className="skeleton" />}
        </section>

        <section className="glass list">
          {dash.data?.key_lifts.map((l) => {
            const last = l.sessions[l.sessions.length - 1];
            return (
              <div className="list-row" key={l.exercise}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }} className="ellipsis">{l.label}</div>
                  <div className="sub">
                    {last ? `${last.best_set.weight_kg ? `${fmtNum(last.best_set.weight_kg, last.best_set.weight_kg % 1 ? 1 : 0)} kg` : "PDC"} × ${last.best_set.reps}` : "—"}
                  </div>
                </div>
                {liftChip(l)}
              </div>
            );
          })}
        </section>

        <div className="span-2">
          <div className="list-header">Séances</div>
          <section className="glass list">
            {workouts.data?.length === 0 && <div className="list-row sub">Importe Liftosaur dans Réglages.</div>}
            {list.map((w) => (
              <div className="list-row" key={w.id}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{fmtDay(w.date, { weekday: "short", day: "numeric", month: "short" })}</div>
                  <div className="sub ellipsis">{w.source === "compensation" ? w.label : `${w.exercises.length} exercices`}</div>
                </div>
                {confirmId === w.id ? (
                  <>
                    <button className="btn small danger" onClick={() => del.mutate(w.id)} disabled={del.isPending}>Retirer</button>
                    <button className="btn small ghost" onClick={() => setConfirmId(null)}>Garder</button>
                  </>
                ) : (
                  <button className="btn small ghost" aria-label={`Retirer la séance du ${fmtDay(w.date)}`} onClick={() => setConfirmId(w.id)}>···</button>
                )}
              </div>
            ))}
          </section>
          {(workouts.data?.length ?? 0) > 5 && (
            <button className="btn ghost small" style={{ margin: "8px 10px" }} onClick={() => setAll(!all)}>
              {all ? "Moins" : "Tout voir"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
