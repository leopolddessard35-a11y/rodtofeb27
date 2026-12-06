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
    <Sheet title="Bienvenue 👋" onClose={onDone}>
      <p className="sub" style={{ margin: "0 4px 16px" }}>
        Trois infos pour démarrer. Le reste arrive tout seul depuis Garmin, Liftosaur et Yazio.
      </p>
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
        <div className="list">
          <div className="list-row field">
            <label htmlFor="o-kcal">Objectif calories actuel dans Yazio</label>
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
        <p className="foot" style={{ margin: "8px 18px 16px" }}>Protéines : on propose 1,8 g par kilo de poids de corps.</p>
        <button className="btn primary" type="submit" style={{ width: "100%" }} disabled={!f.kcal || save.isPending}>
          C'est parti
        </button>
      </form>
    </Sheet>
  );
}
