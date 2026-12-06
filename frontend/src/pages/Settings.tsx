import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { fmtDay, fmtNum } from "../format";
import { getTheme, setTheme, type ThemeChoice } from "../theme";

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "light", label: "Clair" },
  { id: "dark", label: "Sombre" },
];

const ago = (iso: string | null | undefined) => {
  if (!iso) return "jamais";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 60 * 24) return `il y a ${Math.round(min / 60)} h`;
  return `le ${fmtDay(iso.slice(0, 10))}`;
};

function LiftosaurSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const status = useQuery({ queryKey: ["import-status"], queryFn: api.importStatus });
  const upload = useMutation({
    mutationFn: api.importLiftosaur,
    onSuccess: (r) => {
      qc.invalidateQueries();
      setNote(r.already_imported ? "Déjà importé, rien à faire." : `${r.workouts_added} séance(s) ajoutée(s) ✓`);
    },
    onError: (e: Error) => setNote(e.message),
  });
  const scan = useMutation({
    mutationFn: api.scanNow,
    onSuccess: (r) => {
      qc.invalidateQueries();
      setNote(r.files ? `${r.workouts_added} séance(s) ajoutée(s) ✓` : "Rien de nouveau dans le dossier.");
    },
  });
  const onFiles = (files: FileList | null) => files?.[0] && upload.mutate(files[0]);
  return (
    <Sheet title="Liftosaur" onClose={onClose}>
      <div className="section">
        <div
          className={`drop ${over ? "over" : ""}`} role="button" tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
        >
          <strong>{upload.isPending ? "Import…" : "Choisir l'export CSV"}</strong>
          <div className="muted" style={{ marginTop: 4 }}>ou le glisser ici</div>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFiles(e.target.files)} />
        </div>
        {note && <p className="prose" role="status" style={{ marginTop: 12, fontWeight: 600 }}>{note}</p>}
      </div>
      <div className="section">
        <h3>Automatique</h3>
        <p className="prose">
          Dans Liftosaur : Réglages › Exporter en CSV › Enregistrer dans Fichiers ›{" "}
          <strong>{status.data?.inbox_ready ? "iCloud Drive › RoadToFeb27" : "Téléchargements (Mac)"}</strong>.
          L'app le récupère toute seule en moins de 5 minutes.
        </p>
        <p className="prose muted">Dernier import auto : {status.data?.last_auto_import ? `${ago(status.data.last_auto_import.at)} · ${status.data.last_auto_import.workouts_added} séance(s)` : "jamais"}</p>
        <button className="btn small" style={{ marginTop: 12 }} onClick={() => scan.mutate()} disabled={scan.isPending}>
          {scan.isPending ? "Vérification…" : "Vérifier maintenant"}
        </button>
      </div>
      <div className="section">
        <h3>Sans doublon</h3>
        <p className="prose muted">Tu peux réimporter le même fichier ou un export complet : les séances déjà connues sont ignorées.</p>
      </div>
    </Sheet>
  );
}

function GarminSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const g = dash.data?.garmin;
  const sync = useMutation({
    mutationFn: api.garminSync,
    onSuccess: (s) => {
      qc.invalidateQueries();
      toast({ text: s.state === "ok" ? "Garmin à jour ✓" : "Garmin : reconnexion nécessaire" });
    },
  });
  return (
    <Sheet title="Garmin" onClose={onClose}>
      <div className="section rows">
        <div><span className="grow">État</span><span className="v"><span className={`status-dot ${g?.state === "ok" ? "ok" : ""}`} />{g?.state === "ok" ? "Connecté" : "À connecter"}</span></div>
        <div><span className="grow">Dernière synchro</span><span className="v">{ago(g?.last_sync)}</span></div>
        <div><span className="grow">Fréquence</span><span className="v">toutes les heures</span></div>
      </div>
      <button className="btn dark block" onClick={() => sync.mutate()} disabled={sync.isPending} style={{ marginBottom: 12 }}>
        {sync.isPending ? "Synchro…" : "Synchroniser maintenant"}
      </button>
      <div className="section">
        <h3>Ce qui est récupéré</h3>
        <p className="prose">Poids, pas, calories actives, sommeil et Body Battery des 14 derniers jours.</p>
        {g?.state !== "ok" && (
          <p className="prose muted">Pour connecter (une seule fois, sur le Mac) : <code>./run.sh garmin-login</code>. La connexion reste ensuite enregistrée.</p>
        )}
        {g?.error && <p className="prose muted">Détail : {g.error}</p>}
      </div>
    </Sheet>
  );
}

function GoalsSheet({ onClose }: { onClose: () => void }) {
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

function BackupSheet({ last, icloud, onClose }: { last: string | null; icloud: boolean; onClose: () => void }) {
  return (
    <Sheet title="Sauvegarde" onClose={onClose}>
      <div className="section rows">
        <div><span className="grow">Dernière copie</span><span className="v">{last ? fmtDay(last, { weekday: "short", day: "numeric", month: "short" }) : "bientôt"}</span></div>
        <div><span className="grow">Emplacement</span><span className="v">{icloud ? "iCloud Drive" : "Mac"}</span></div>
        <div><span className="grow">Copies gardées</span><span className="v">14 jours</span></div>
      </div>
      <div className="section">
        <h3>Tes données</h3>
        <p className="prose">Tout ce que tu saisis est enregistré tout de suite sur le Mac, dans <code>RoadToFeb27/data</code>. Les mises à jour de l'app n'y touchent jamais.</p>
        <p className="prose muted">
          Chaque jour, une copie part dans {icloud ? "iCloud Drive › RoadToFeb27 › Sauvegardes" : "RoadToFeb27/data/backups"}.
          Pour restaurer : arrête l'app, remplace <code>data/roadtofeb27.sqlite</code> par une copie, relance.
        </p>
      </div>
    </Sheet>
  );
}

function YazioSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const url = `${window.location.origin}/api/nutrition/health`;
  return (
    <Sheet title="Yazio" onClose={onClose}>
      <div className="section">
        <h3>Adresse du raccourci</h3>
        <p className="prose" style={{ wordBreak: "break-all", fontWeight: 600 }}>{url}</p>
        <button className="btn small" style={{ marginTop: 12 }} onClick={() => navigator.clipboard?.writeText(url).then(() => toast({ text: "Adresse copiée" }))}>
          Copier
        </button>
      </div>
      <div className="section">
        <h3>Comment ça marche</h3>
        <p className="prose">Yazio écrit tes calories dans Santé. Un raccourci iPhone lit Santé chaque soir et les envoie à l'app : tu n'as rien à faire.</p>
        <p className="prose muted">La recette du raccourci est dans le dossier <code>shortcuts</code> du projet. L'iPhone doit être sur le même Wi-Fi que le Mac.</p>
      </div>
    </Sheet>
  );
}

function AppearanceSheet({ onClose }: { onClose: () => void }) {
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());
  return (
    <Sheet title="Apparence" onClose={onClose}>
      <div className="section">
        <div className="segmented" role="group" aria-label="Apparence">
          {THEMES.map((t) => (
            <button key={t.id} aria-pressed={theme === t.id} onClick={() => { setTheme(t.id); setThemeState(t.id); }}>{t.label}</button>
          ))}
        </div>
        <p className="prose muted" style={{ marginTop: 12 }}>Auto suit le réglage de l'appareil. Le choix est propre à chaque appareil (Mac, iPhone).</p>
      </div>
    </Sheet>
  );
}

type Open = null | "liftosaur" | "garmin" | "goals" | "backup" | "yazio" | "appearance";

export function Settings() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const status = useQuery({ queryKey: ["import-status"], queryFn: api.importStatus });
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const g = dash.data?.garmin;
  const auto = status.data?.last_auto_import;
  const themeLabel = THEMES.find((t) => t.id === getTheme())?.label;

  return (
    <>
      <header className="head">
        <div>
          <div className="eyebrow">Sources et données</div>
          <h1>Réglages</h1>
        </div>
      </header>

      <div className="tiles">
        <Tile label="Liftosaur" onOpen={() => setOpen("liftosaur")}>
          <div className="num s">CSV</div>
          <div className="muted">{auto ? `auto ${ago(auto.at)}` : status.data?.inbox_ready ? "dossier iCloud prêt" : "Téléchargements"}</div>
        </Tile>

        <Tile label="Garmin" onOpen={() => setOpen("garmin")}>
          <div className="num s" style={{ fontSize: 22 }}><span className={`status-dot ${g?.state === "ok" ? "ok" : ""}`} />{g?.state === "ok" ? "Connecté" : "À connecter"}</div>
          <div className="muted">synchro {ago(g?.last_sync)}</div>
        </Tile>

        <Tile label="Objectifs" dark className="wide compact" onOpen={() => setOpen("goals")}>
          <div style={{ display: "flex", gap: 28 }}>
            <div><div className="num">{fmtNum(settings.data?.kcal_target)}</div><div className="muted">kcal / jour</div></div>
            <div><div className="num">{fmtNum(settings.data?.protein_target_g)}<small>g</small></div><div className="muted">protéines</div></div>
          </div>
        </Tile>

        <Tile label="Yazio" onOpen={() => setOpen("yazio")}>
          <div className="num s" style={{ fontSize: 22 }}>Raccourci</div>
          <div className="muted">via Santé, chaque soir</div>
        </Tile>

        <Tile label="Sauvegarde" onOpen={() => setOpen("backup")}>
          <div className="num s" style={{ fontSize: 22 }}><span className={`status-dot ${dash.data?.last_backup ? "ok" : ""}`} />{dash.data?.last_backup ? fmtDay(dash.data.last_backup) : "Bientôt"}</div>
          <div className="muted">copie quotidienne</div>
        </Tile>

        <Tile label="Apparence" className="wide compact" onOpen={() => setOpen("appearance")}>
          <div className="num s" style={{ fontSize: 22 }}>{themeLabel}</div>
        </Tile>
      </div>

      {open === "liftosaur" && <LiftosaurSheet onClose={close} />}
      {open === "garmin" && <GarminSheet onClose={close} />}
      {open === "goals" && <GoalsSheet onClose={close} />}
      {open === "backup" && <BackupSheet last={dash.data?.last_backup ?? null} icloud={!!status.data?.inbox_ready} onClose={close} />}
      {open === "yazio" && <YazioSheet onClose={close} />}
      {open === "appearance" && <AppearanceSheet onClose={close} />}
    </>
  );
}
