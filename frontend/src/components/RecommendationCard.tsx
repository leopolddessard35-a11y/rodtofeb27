import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Recommendation } from "../api";
import { api } from "../api";
import { fmtNum } from "../format";
import { useToast } from "./Toast";

const LOOK: Record<Recommendation["kind"], { color: string; badge: string; title: string }> = {
  increase: { color: "var(--blue)", badge: "↑", title: "Petit coup de pouce" },
  decrease: { color: "var(--indigo)", badge: "≈", title: "On lisse" },
  consolidate: { color: "var(--teal)", badge: "⌂", title: "Retour au palier" },
  hold: { color: "var(--green)", badge: "✓", title: "Rien à changer" },
  insufficient_data: { color: "var(--label-3)", badge: "…", title: "On y voit bientôt clair" },
};

export function RecommendationCard({ rec }: { rec: Recommendation }) {
  const qc = useQueryClient();
  const toast = useToast();
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "apply" | "dismiss" }) => api.decide(id, action),
    onSuccess: (_r, v) => {
      qc.invalidateQueries();
      toast({ text: v.action === "apply" ? "Nouvel objectif enregistré ✓" : "Ok, on garde l'objectif actuel" });
    },
  });
  const look = LOOK[rec.kind];
  const newTarget = rec.kcal_target != null ? rec.kcal_target + rec.delta_kcal : null;
  return (
    <div className="card">
      <div className="card-title">
        <span>Calories</span>
        <span className="spacer" />
        {rec.kcal_target != null && <span className="chip gray">Objectif {fmtNum(rec.kcal_target)} kcal</span>}
      </div>
      <div className="banner">
        <span className="badge" style={{ background: look.color }} aria-hidden>{look.badge}</span>
        <div className="stack" style={{ gap: 4 }}>
          <strong>{look.title}{rec.delta_kcal ? ` · ${rec.delta_kcal > 0 ? "+" : "−"}${Math.abs(rec.delta_kcal)} kcal` : ""}</strong>
          <span className="sub">{rec.message}</span>
        </div>
      </div>
      {rec.tips.map((t) => <div className="tip" key={t}>{t}</div>)}
      {rec.notes.map((n) => <p className="foot" key={n} style={{ margin: "10px 0 0" }}>{n}</p>)}
      {rec.id != null && (
        <div className="row" style={{ marginTop: 14, flexWrap: "wrap" }}>
          <button
            className="btn primary small" disabled={decide.isPending}
            onClick={() => decide.mutate({ id: rec.id!, action: "apply" })}
          >
            Fait dans Yazio{newTarget ? ` (${fmtNum(newTarget)} kcal)` : ""}
          </button>
          <button className="btn small plain" disabled={decide.isPending} onClick={() => decide.mutate({ id: rec.id!, action: "dismiss" })}>
            Pas maintenant
          </button>
        </div>
      )}
    </div>
  );
}
