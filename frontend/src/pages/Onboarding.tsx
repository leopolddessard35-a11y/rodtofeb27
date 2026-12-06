import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Sheet } from "../components/Sheet";

export function Onboarding({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ kcal: "", weight: "", protein: "" });
  const suggested = f.weight ? Math.round(Number(f.weight) * 1.8) : null;
  const save = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      onDone();
    },
  });
  const digits = (v: string) => v.replace(/[^\d.,]/g, "").replace(",", ".");

  return (
    <Sheet title="Pour démarrer" onClose={onDone}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({
            kcal_target: Number(f.kcal),
            start_weight_kg: f.weight ? Number(f.weight) : undefined,
            protein_target_g: Number(f.protein) || suggested || undefined,
          });
        }}
      >
        <div className="glass list">
          <div className="list-row field">
            <label htmlFor="o-kcal">Objectif Yazio (kcal)</label>
            <input id="o-kcal" inputMode="numeric" required placeholder="2 700" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="list-row field">
            <label htmlFor="o-w">Poids actuel (kg)</label>
            <input id="o-w" inputMode="decimal" placeholder="64" value={f.weight} onChange={(e) => setF({ ...f, weight: digits(e.target.value) })} />
          </div>
          <div className="list-row field">
            <label htmlFor="o-p">Protéines (g/jour)</label>
            <input id="o-p" inputMode="numeric" placeholder={suggested ? String(suggested) : "120"} value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value.replace(/\D/g, "") })} />
          </div>
        </div>
        <button className="btn primary" type="submit" style={{ width: "100%", marginTop: 16 }} disabled={!f.kcal || save.isPending}>
          C'est parti
        </button>
      </form>
    </Sheet>
  );
}
