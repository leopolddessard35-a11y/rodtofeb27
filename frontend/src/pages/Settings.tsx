import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { getTheme, setTheme, type ThemeChoice } from "../theme";

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "light", label: "Clair" },
  { id: "dark", label: "Sombre" },
];

export function Settings() {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [goals, setGoals] = useState({ kcal: "", protein: "" });
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());
  const status = useQuery({ queryKey: ["import-status"], queryFn: api.importStatus });
  const scan = useMutation({
    mutationFn: api.scanNow,
    onSuccess: (r) => {
      qc.invalidateQueries();
      setNote(r.files ? `${r.workouts_added} séance(s) ajoutée(s).` : "Rien de nouveau.");
    },
  });

  useEffect(() => {
    if (settings.data) setGoals({ kcal: String(settings.data.kcal_target ?? ""), protein: String(settings.data.protein_target_g ?? "") });
  }, [settings.data]);

  const upload = useMutation({
    mutationFn: api.importLiftosaur,
    onSuccess: (r) => {
      qc.invalidateQueries();
      setNote(r.already_imported ? "Déjà importé." : `${r.workouts_added} séance(s) ajoutée(s).`);
    },
    onError: (e: Error) => setNote(e.message),
  });
  const sync = useMutation({
    mutationFn: api.garminSync,
    onSuccess: (s) => {
      qc.invalidateQueries();
      toast({ text: s.state === "ok" ? "Garmin à jour ✓" : "Garmin : reconnexion nécessaire" });
    },
  });
  const save = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      toast({ text: "Enregistré ✓" });
    },
  });
  const onFiles = (files: FileList | null) => files?.[0] && upload.mutate(files[0]);
  const garminOk = dash.data?.garmin.state === "ok";
  const url = `${window.location.origin}/api/nutrition/health`;

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Sources</div>
        <h1 className="large-title">Réglages</h1>
      </header>

      <div className="grid">
        <section className="glass card">
          <div className="card-title">Liftosaur</div>
          <div
            className={`drop ${over ? "over" : ""}`} role="button" tabIndex={0}
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
          >
            <strong>{upload.isPending ? "Import…" : "Déposer l'export CSV"}</strong>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFiles(e.target.files)} />
          </div>
          <div className="row between" style={{ marginTop: 12 }}>
            <span className="sub">
              {status.data?.inbox_ready ? "Auto : iCloud Drive › RoadToFeb27" : "Auto : dossier Téléchargements"}
            </span>
            <button className="btn small ghost" onClick={() => scan.mutate()} disabled={scan.isPending}>Vérifier</button>
          </div>
          {note && <div className="note" role="status">{note}</div>}
        </section>

        <section className="glass list">
          <div className="list-row">
            <span className="grow" style={{ fontWeight: 600 }}>Garmin</span>
            <span className={`chip ${garminOk ? "" : "gray"}`}>{garminOk ? "Connecté" : "À connecter"}</span>
          </div>
          <div className="list-row">
            <button className="btn small" onClick={() => sync.mutate()} disabled={sync.isPending}>
              {sync.isPending ? "Synchro…" : "Synchroniser"}
            </button>
          </div>
          {!garminOk && <div className="list-row sub">Sur le Mac : <code>./run.sh garmin-login</code></div>}
        </section>

        <form
          className="glass list"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ kcal_target: Number(goals.kcal) || undefined, protein_target_g: Number(goals.protein) || undefined });
          }}
        >
          <div className="list-row field">
            <label htmlFor="s-kcal">Calories</label>
            <input id="s-kcal" inputMode="numeric" value={goals.kcal} onChange={(e) => setGoals({ ...goals, kcal: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="list-row field">
            <label htmlFor="s-prot">Protéines (g)</label>
            <input id="s-prot" inputMode="numeric" value={goals.protein} onChange={(e) => setGoals({ ...goals, protein: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="list-row"><button className="btn small" type="submit" disabled={save.isPending}>Enregistrer</button></div>
        </form>

        <section className="glass card">
          <div className="card-title">Apparence</div>
          <div className="segmented" role="group" aria-label="Apparence">
            {THEMES.map((t) => (
              <button key={t.id} aria-pressed={theme === t.id} onClick={() => { setTheme(t.id); setThemeState(t.id); }}>
                {t.label}
              </button>
            ))}
          </div>
        </section>

        <section className="glass list">
          <div className="list-row">
            <span className="grow" style={{ fontWeight: 600 }}>Raccourci Yazio</span>
            <button className="btn small" onClick={() => navigator.clipboard?.writeText(url).then(() => toast({ text: "Adresse copiée" }))}>
              Copier l'adresse
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
