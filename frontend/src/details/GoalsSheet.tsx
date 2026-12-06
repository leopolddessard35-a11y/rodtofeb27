import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";

export function GoalsSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const [goals, setGoals] = useState({ kcal: "", protein: "" });
  useEffect(() => {
    if (settings.data) setGoals({ kcal: String(settings.data.kcal_target ?? ""), protein: String(settings.data.protein_target_g ?? "") });
  }, [settings.data]);
  const save = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
      toast({ text: "Objectifs enregistrés ✓" });
    },
  });
  return (
    <Sheet title="Objectifs" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate({ kcal_target: Number(goals.kcal) || undefined, protein_target_g: Number(goals.protein) || undefined }); }}>
        <div className="section">
          <div className="field">
            <label htmlFor="s-kcal">Calories / jour</label>
            <input id="s-kcal" inputMode="numeric" value={goals.kcal} onChange={(e) => setGoals({ ...goals, kcal: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="field">
            <label htmlFor="s-prot">Protéines (g)</label>
            <input id="s-prot" inputMode="numeric" value={goals.protein} onChange={(e) => setGoals({ ...goals, protein: e.target.value.replace(/\D/g, "") })} />
          </div>
        </div>
        <p className="prose muted" style={{ margin: "0 6px 14px" }}>Garde le même chiffre que dans Yazio. L'app te proposera elle-même les ajustements.</p>
        <button className="btn primary block" type="submit" disabled={save.isPending}>Enregistrer</button>
      </form>
    </Sheet>
  );
}

