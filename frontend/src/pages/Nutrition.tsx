import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Ring } from "../components/Ring";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { fmtNum, isoToday } from "../format";

function AddDay({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ date: isoToday(), kcal: "", protein: "" });
  const save = useMutation({
    mutationFn: api.saveNutrition,
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
      toast({ text: "Journée enregistrée ✓" });
    },
  });
  return (
    <Sheet title="Ajouter une journée" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ date: f.date, kcal: Number(f.kcal), protein_g: f.protein ? Number(f.protein) : null });
        }}
      >
        <div className="glass list">
          <div className="list-row field">
            <label htmlFor="n-date">Jour</label>
            <input id="n-date" type="date" value={f.date} max={isoToday()} onChange={(e) => setF({ ...f, date: e.target.value })} style={{ width: 160 }} />
          </div>
          <div className="list-row field">
            <label htmlFor="n-kcal">Calories</label>
            <input id="n-kcal" inputMode="numeric" placeholder="2800" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="list-row field">
            <label htmlFor="n-prot">Protéines (g)</label>
            <input id="n-prot" inputMode="numeric" placeholder="130" value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value.replace(/\D/g, "") })} />
          </div>
        </div>
        <button className="btn primary" type="submit" style={{ width: "100%", marginTop: 16 }} disabled={!f.kcal || save.isPending}>
          Enregistrer
        </button>
      </form>
    </Sheet>
  );
}

export function Nutrition() {
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [adding, setAdding] = useState(false);
  const n = dash.data?.nutrition;

  return (
    <div className="narrow">
      <header className="page-head">
        <div className="eyebrow">Moyenne 7 jours</div>
        <h1 className="large-title">Nutrition</h1>
      </header>
      <div className="grid one">
        <section className="glass card span-2">
          <div className="row" style={{ justifyContent: "space-around", gap: 16 }}>
            {[
              { label: "kcal", value: n?.avg_kcal_7d, target: n?.kcal_target, color: "var(--green)" },
              { label: "g protéines", value: n?.avg_protein_7d, target: n?.protein_target_g, color: "var(--purple)" },
            ].map((m) => (
              <div key={m.label} className="stack" style={{ alignItems: "center", gap: 10 }}>
                <Ring value={m.value ?? 0} max={m.target ?? 1} size={128} stroke={12} color={m.color}>
                  <div>
                    <div className="big" style={{ fontSize: 26 }}>{fmtNum(m.value)}</div>
                    <div className="sub" style={{ fontSize: 12 }}>{m.label}</div>
                  </div>
                </Ring>
                <div className="sub">objectif {fmtNum(m.target)}</div>
              </div>
            ))}
          </div>
        </section>
        <button className="glass cta span-2" onClick={() => setAdding(true)}>Ajouter une journée</button>
      </div>
      {adding && <AddDay onClose={() => setAdding(false)} />}
    </div>
  );
}
