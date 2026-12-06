import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Ring } from "../components/Ring";
import { useToast } from "../components/Toast";
import { fmtDay, fmtNum, isoToday } from "../format";

export function Nutrition() {
  const qc = useQueryClient();
  const toast = useToast();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const days = useQuery({ queryKey: ["nutrition"], queryFn: () => api.nutrition(21) });
  const [form, setForm] = useState({ date: isoToday(), kcal: "", protein: "" });
  const save = useMutation({
    mutationFn: api.saveNutrition,
    onSuccess: () => {
      qc.invalidateQueries();
      setForm((f) => ({ ...f, kcal: "", protein: "" }));
      toast({ text: "Journée enregistrée ✓" });
    },
  });
  const n = dash.data?.nutrition;

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Moyenne sur 7 jours</div>
        <h1 className="large-title">Nutrition</h1>
      </header>
      <div className="grid">
        <section className="card">
          <div className="row" style={{ gap: 18 }}>
            <Ring value={n?.avg_kcal_7d ?? 0} max={n?.kcal_target ?? 1} color="var(--orange)" size={104}>
              <div>
                <div style={{ fontFamily: "var(--round)", fontWeight: 700, fontSize: 20 }}>{fmtNum(n?.avg_kcal_7d)}</div>
                <div className="foot" style={{ fontSize: 11 }}>kcal/j</div>
              </div>
            </Ring>
            <div className="stack" style={{ gap: 4 }}>
              <strong>Calories</strong>
              <span className="sub">Objectif {fmtNum(n?.kcal_target)} kcal</span>
              <span className="foot">{n?.logged_days_7d ?? 0} jours loggés sur 7</span>
            </div>
          </div>
        </section>
        <section className="card">
          <div className="row" style={{ gap: 18 }}>
            <Ring value={n?.avg_protein_7d ?? 0} max={n?.protein_target_g ?? 1} color="var(--pink)" size={104}>
              <div>
                <div style={{ fontFamily: "var(--round)", fontWeight: 700, fontSize: 20 }}>{fmtNum(n?.avg_protein_7d)}</div>
                <div className="foot" style={{ fontSize: 11 }}>g/j</div>
              </div>
            </Ring>
            <div className="stack" style={{ gap: 4 }}>
              <strong>Protéines</strong>
              <span className="sub">Objectif {fmtNum(n?.protein_target_g)} g</span>
              <span className="foot">La base pour construire du muscle</span>
            </div>
          </div>
        </section>

        <div className="span-2">
          <div className="list-header">Ajouter une journée à la main</div>
          <form
            className="list"
            onSubmit={(e) => {
              e.preventDefault();
              const kcal = Number(form.kcal);
              if (!kcal) return;
              save.mutate({ date: form.date, kcal, protein_g: form.protein ? Number(form.protein) : null });
            }}
          >
            <div className="list-row field">
              <label htmlFor="n-date">Jour</label>
              <input id="n-date" type="date" value={form.date} max={isoToday()} onChange={(e) => setForm({ ...form, date: e.target.value })} style={{ width: 160 }} />
            </div>
            <div className="list-row field">
              <label htmlFor="n-kcal">Calories</label>
              <input id="n-kcal" inputMode="numeric" placeholder="2 800" value={form.kcal} onChange={(e) => setForm({ ...form, kcal: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="list-row field">
              <label htmlFor="n-prot">Protéines (g)</label>
              <input id="n-prot" inputMode="numeric" placeholder="130" value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="list-row">
              <button className="btn primary small" type="submit" disabled={!form.kcal || save.isPending}>Enregistrer la journée</button>
            </div>
          </form>
          <div className="list-footer">Normalement, le Raccourci iOS envoie Yazio tout seul. Ce formulaire sert de secours.</div>

          <div className="list-header">3 dernières semaines</div>
          <div className="list">
            {days.data?.days.length === 0 && <div className="list-row"><span className="sub">Rien de reçu pour l'instant. Voir Réglages → Yazio.</span></div>}
            {days.data?.days.map((d) => (
              <div className="list-row" key={d.date}>
                <span className="grow title">{fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                <span className="value">{fmtNum(d.kcal)} kcal · {fmtNum(d.protein_g)} g P</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
