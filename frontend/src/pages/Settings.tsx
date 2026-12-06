import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { ImportResult } from "../api";
import { api } from "../api";
import { useToast } from "../components/Toast";

export function Settings() {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [over, setOver] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [goals, setGoals] = useState({ kcal: "", protein: "" });

  useEffect(() => {
    if (settings.data) {
      setGoals({ kcal: String(settings.data.kcal_target ?? ""), protein: String(settings.data.protein_target_g ?? "") });
    }
  }, [settings.data]);

  const upload = useMutation({
    mutationFn: api.importLiftosaur,
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries();
    },
  });
  const sync = useMutation({
    mutationFn: api.garminSync,
    onSuccess: (s) => {
      qc.invalidateQueries();
      toast({ text: s.state === "ok" ? "Garmin synchronisé ✓" : "Garmin : connexion à refaire sur le Mac" });
    },
  });
  const saveGoals = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      toast({ text: "Objectifs enregistrés ✓" });
    },
  });

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) upload.mutate(f);
  };
  const garmin = dash.data?.garmin;
  const ingestUrl = `${window.location.origin}/api/nutrition/health`;

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Sources & objectifs</div>
        <h1 className="large-title">Réglages</h1>
      </header>

      <div className="grid">
        <div>
          <div className="list-header">Liftosaur</div>
          <div className="card">
            <div
              className={`drop ${over ? "over" : ""}`}
              role="button" tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
            >
              <div style={{ fontSize: 30 }} aria-hidden>📥</div>
              <strong>{upload.isPending ? "Import en cours…" : "Dépose ton export CSV ici"}</strong>
              <div className="foot">ou touche pour choisir le fichier</div>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFiles(e.target.files)} />
            </div>
            {result && (
              <div className="tip" role="status">
                {result.already_imported
                  ? "Ce fichier a déjà été importé — rien de nouveau."
                  : `${result.workouts_added} nouvelle(s) séance(s) · ${result.workouts_skipped} déjà connue(s).`}
                {result.lower_body_exercises.length > 0 && (
                  <div className="foot" style={{ marginTop: 6 }}>
                    Exercices bas du corps repérés ({result.lower_body_exercises.join(", ")}). Pas de souci — pense juste à ton ischio : repos complet pour l'instant.
                  </div>
                )}
              </div>
            )}
            {upload.isError && <div className="tip" style={{ color: "var(--pink)" }}>{(upload.error as Error).message}</div>}
          </div>
          <div className="list-footer">Liftosaur → Réglages → Exporter l'historique en CSV. Tu peux réimporter l'export complet à chaque fois : les doublons sont ignorés.</div>
        </div>

        <div>
          <div className="list-header">Garmin Connect</div>
          <div className="list">
            <div className="list-row">
              <span className="grow title">État</span>
              <span className={`chip ${garmin?.state === "ok" ? "" : garmin?.state === "error" ? "orange" : "gray"}`}>
                {garmin?.state === "ok" ? "Connecté" : garmin?.state === "error" ? "Erreur temporaire" : "À connecter"}
              </span>
            </div>
            {garmin?.last_sync && (
              <div className="list-row">
                <span className="grow title">Dernière synchro</span>
                <span className="value">{new Date(garmin.last_sync).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>
              </div>
            )}
            <div className="list-row">
              <button className="btn small" onClick={() => sync.mutate()} disabled={sync.isPending}>
                {sync.isPending ? "Synchronisation…" : "Synchroniser maintenant"}
              </button>
            </div>
          </div>
          {garmin?.state !== "ok" && (
            <div className="list-footer">
              Première connexion (une seule fois) : dans le Terminal du Mac, lance <code>./run.sh garmin-login</code> puis entre ton code 2FA.
            </div>
          )}
        </div>

        <div>
          <div className="list-header">Objectifs</div>
          <form
            className="list"
            onSubmit={(e) => {
              e.preventDefault();
              saveGoals.mutate({ kcal_target: Number(goals.kcal) || undefined, protein_target_g: Number(goals.protein) || undefined });
            }}
          >
            <div className="list-row field">
              <label htmlFor="s-kcal">Calories (objectif Yazio)</label>
              <input id="s-kcal" inputMode="numeric" value={goals.kcal} onChange={(e) => setGoals({ ...goals, kcal: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="list-row field">
              <label htmlFor="s-prot">Protéines (g/jour)</label>
              <input id="s-prot" inputMode="numeric" value={goals.protein} onChange={(e) => setGoals({ ...goals, protein: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="list-row"><button className="btn small primary" type="submit" disabled={saveGoals.isPending}>Enregistrer</button></div>
          </form>
          <div className="list-footer">Modifie l'objectif ici seulement si tu l'as changé dans Yazio toi-même.</div>
        </div>

        <div>
          <div className="list-header">Yazio (Raccourci iOS)</div>
          <div className="list">
            <div className="list-row">
              <div className="grow">
                <div className="title">Adresse d'envoi</div>
                <div className="foot" style={{ wordBreak: "break-all" }}>{ingestUrl}</div>
              </div>
              <button className="btn small" onClick={() => navigator.clipboard?.writeText(ingestUrl).then(() => toast({ text: "Adresse copiée" }))}>Copier</button>
            </div>
          </div>
          <div className="list-footer">Le pas-à-pas est dans <code>shortcuts/yazio_shortcut.md</code>.</div>
        </div>

        <div>
          <div className="list-header">Exercices clés suivis</div>
          <div className="list">
            {dash.data?.key_lifts.map((l) => (
              <div className="list-row" key={l.exercise}>
                <span className="grow title">{l.label}</span>
                <span className="value foot">{l.exercise}</span>
              </div>
            ))}
          </div>
          <div className="list-footer">Bas du corps et cardio : en pause pour laisser l'ischio récupérer.</div>
        </div>
      </div>
    </>
  );
}
