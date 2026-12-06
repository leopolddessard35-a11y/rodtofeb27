import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Recommendation } from "../api";
import { api } from "../api";
import { fmtNum } from "../format";
import { useToast } from "./Toast";

export function RecommendationCard({ rec }: { rec: Recommendation }) {
  const qc = useQueryClient();
  const toast = useToast();
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "apply" | "dismiss" }) => api.decide(id, action),
    onSuccess: (_r, v) => {
      qc.invalidateQueries();
      toast({ text: v.action === "apply" ? "Objectif mis à jour ✓" : "Objectif inchangé" });
    },
  });
  const next = rec.kcal_target != null ? rec.kcal_target + rec.delta_kcal : null;
  return (
    <section className="glass card">
      <div className="card-title">
        Calories
        <span className="spacer" />
        <span className="chip">{rec.delta_kcal > 0 ? "+" : "−"}{Math.abs(rec.delta_kcal)} kcal</span>
      </div>
      <div style={{ fontWeight: 600 }}>{rec.message}</div>
      {rec.id != null && (
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn primary small" disabled={decide.isPending} onClick={() => decide.mutate({ id: rec.id!, action: "apply" })}>
            Fait dans Yazio{next ? ` · ${fmtNum(next)}` : ""}
          </button>
          <button className="btn ghost small" disabled={decide.isPending} onClick={() => decide.mutate({ id: rec.id!, action: "dismiss" })}>
            Plus tard
          </button>
        </div>
      )}
    </section>
  );
}
