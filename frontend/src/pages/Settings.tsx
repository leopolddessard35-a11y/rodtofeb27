import { NotifySheet } from "../details/NotifySheet";
import { CLAUDE_URL_KEY } from "../components/ClaudeButton";
import { PasteWorkout } from "../components/PasteWorkout";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { LoadError } from "../components/LoadError";
import { scanMessage } from "../scanMessage";
import { Tile } from "../components/Tile";
import { AccessPanel } from "../details/Access";
import { useToast } from "../components/Toast";
import { fmtDay, fmtNum } from "../format";
import { GoalsSheet } from "../details/GoalsSheet";
import { GarminConnect, GuideSheet, ProgramSheet, Steps, type GuideId } from "../details/Guides";
import { copyText } from "../clipboard";
import { DAYS, DayChips } from "./Onboarding";
import { ExportButton, SourcesDetail } from "../details/Motivation";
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
      setNote(scanMessage(r));
    },
  });
  const [diag, setDiag] = useState<string | null>(null);
  const diagnose = useMutation({
    mutationFn: api.importDiagnose,
    onSuccess: (d) =>
      setDiag(
        [`Python : ${d.python}`, ...d.folders.map((f) => `${f.path}\n  ${!f.exists ? "dossier absent" : f.error ? `REFUSÉ (${f.error})` : f.files.length ? f.files.join(", ") : "vide"}`)].join("\n"),
      ),
    onError: (e: Error) => setDiag(e.message),
  });
  const onFiles = (files: FileList | null) => files?.[0] && upload.mutate(files[0]);
  return (
    <Sheet title="Liftosaur" onClose={onClose}>
      <div className="section">
        <h3>Coller une séance</h3>
        <p className="prose muted" style={{ marginBottom: 10 }}>Fin de séance dans Liftosaur › Partager › <strong>Copy as Text</strong>, puis colle ici.</p>
        <PasteWorkout />
      </div>
      <div className="section">
        <h3>Fichier</h3>
        <div
          className={`drop ${over ? "over" : ""}`} role="button" tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
        >
          <strong>{upload.isPending ? "Import…" : "Choisir l'export (CSV ou JSON)"}</strong>
          <div className="muted" style={{ marginTop: 4 }}>ou le glisser ici</div>
          <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" hidden onChange={(e) => onFiles(e.target.files)} />
        </div>
        {note && <p className="prose" role="status" style={{ marginTop: 12, fontWeight: 600 }}>{note}</p>}
      </div>
      {status.data?.server ? (
        <div className="section">
          <h3>Sur le serveur</h3>
          <p className="prose">L'app ne voit pas les dossiers de ton iPhone ni du Mac : après la séance, utilise « Coller une séance » ou choisis le fichier ci-dessus.</p>
        </div>
      ) : (
        <div className="section">
          <h3>Automatique</h3>
          <p className="prose">
            Dans Liftosaur : Réglages › Exporter en CSV (ou sauvegarde JSON) › Enregistrer dans Fichiers ›{" "}
            <strong>{status.data?.inbox_ready ? "iCloud Drive › RoadToFeb27" : "Téléchargements (Mac)"}</strong>.
            L'app le récupère toute seule en moins de 5 minutes.
          </p>
          <p className="prose muted">Dernier import auto : {status.data?.last_auto_import ? `${ago(status.data.last_auto_import.at)} · ${status.data.last_auto_import.workouts_added} séance(s)` : "jamais"}</p>
          <button className="btn small" style={{ marginTop: 12 }} onClick={() => scan.mutate()} disabled={scan.isPending}>
            {scan.isPending ? "Vérification…" : "Vérifier maintenant"}
          </button>
          <button className="btn small ghost" style={{ marginTop: 12, marginLeft: 8 }} onClick={() => diagnose.mutate()} disabled={diagnose.isPending}>Diagnostic</button>
          {diag && <pre className="prose muted" style={{ marginTop: 12, whiteSpace: "pre-wrap", wordBreak: "break-all", fontSize: 12 }}>{diag}</pre>}
        </div>
      )}
      <ClaudeSetup />
      <div className="section">
        <h3>Sans doublon</h3>
        <p className="prose muted">Tu peux réimporter le même fichier ou un export complet : les séances déjà connues sont ignorées.</p>
      </div>
    </Sheet>
  );
}

function ClaudeSetup() {
  const toast = useToast();
  const instr = useQuery({ queryKey: ["claude-instructions"], queryFn: api.claudeInstructions, staleTime: Infinity });
  const [url, setUrl] = useState(() => localStorage.getItem(CLAUDE_URL_KEY) ?? "");
  const saveUrl = (v: string) => {
    setUrl(v);
    if (v.trim()) localStorage.setItem(CLAUDE_URL_KEY, v.trim());
    else localStorage.removeItem(CLAUDE_URL_KEY);
  };
  const copy = () => instr.data && toast({ text: copyText(instr.data.text) ? "Instructions copiées ✓" : "Copie impossible" });
  return (
    <div className="section">
      <h3>Analyse par Claude</h3>
      <Steps items={[
        <>Sur claude.ai : <strong>Projets › Nouveau projet</strong>, nomme-le « RoadToFeb27 ».</>,
        <>Copie les instructions ci-dessous et colle-les dans <strong>Instructions du projet</strong>.</>,
        "Colle ici le lien du projet (barre d'adresse) : le bouton l'ouvrira directement.",
        <>Après chaque séance : <strong>Envoyer à Claude</strong> (après le collage, ou dans Séances), puis colle dans une nouvelle conversation du projet.</>,
      ]} />
      <button className="btn small" style={{ marginTop: 12 }} onClick={copy} disabled={!instr.data}>Copier les instructions du projet</button>
      <label style={{ display: "flex", flexDirection: "column", alignItems: "stretch", marginTop: 14 }}>
        <span className="muted" style={{ fontSize: 13 }}>Lien du projet Claude</span>
        <input
          type="url" inputMode="url" placeholder="https://claude.ai/project/…" value={url}
          onChange={(e) => saveUrl(e.target.value)} className="paste-box" style={{ marginTop: 6, fontFamily: "inherit" }}
        />
      </label>
    </div>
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
      {g?.state === "ok" ? (
        <button className="btn dark block" onClick={() => sync.mutate()} disabled={sync.isPending} style={{ marginBottom: 12 }}>
          {sync.isPending ? "Synchro…" : "Synchroniser maintenant"}
        </button>
      ) : (
        <div style={{ marginBottom: 12 }}><GarminConnect /></div>
      )}
      <div className="section">
        <h3>Ce qui est récupéré</h3>
        <p className="prose">Poids, pas, calories actives, sommeil et Body Battery des 14 derniers jours.</p>
        {g?.state !== "ok" && (
          <p className="prose muted">Plan B, sur le Mac dans le Terminal : <code>./run.sh garmin-login</code>.</p>
        )}
        {g?.error && <p className="prose muted">Détail : {g.error}</p>}
      </div>
    </Sheet>
  );
}

function BackupSheet({ last, icloud, server, onClose }: { last: string | null; icloud: boolean; server: boolean; onClose: () => void }) {
  return (
    <Sheet title="Sauvegarde" onClose={onClose}>
      <div className="section rows">
        <div><span className="grow">Dernière copie</span><span className="v">{last ? fmtDay(last, { weekday: "short", day: "numeric", month: "short" }) : "bientôt"}</span></div>
        <div><span className="grow">Emplacement</span><span className="v">{server ? "Serveur" : icloud ? "iCloud Drive" : "Mac"}</span></div>
        <div><span className="grow">Copies gardées</span><span className="v">14 jours</span></div>
      </div>
      <div className="section">
        <h3>Tes données</h3>
        <p className="prose">Tout ce que tu saisis est enregistré tout de suite {server ? "sur le serveur" : "sur le Mac"}, dans <code>RoadToFeb27/data</code>. Les mises à jour de l'app n'y touchent jamais.</p>
        {server && <p className="prose">Chaque semaine, une copie complète part aussi dans ta boîte Gmail (Réglages › Notifications › Sauvegarde par mail).</p>}
        <p className="prose muted">
          Chaque jour, une copie part dans {icloud ? "iCloud Drive › RoadToFeb27 › Sauvegardes" : "RoadToFeb27/data/backups"}.
          Pour restaurer : arrête l'app, supprime les fichiers <code>-wal</code> et <code>-shm</code> à côté de la base, remplace <code>data/roadtofeb27.sqlite</code> par une copie, relance.
        </p>
      </div>
      <div className="section">
        <h3>Exporter</h3>
        <p className="prose muted" style={{ marginBottom: 12 }}>Un fichier .zip avec tes séances, ta nutrition et tes données Garmin en CSV : s'ouvre dans Numbers ou Excel.</p>
        <ExportButton />
      </div>
    </Sheet>
  );
}

function PlanningSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const [rest, setRest] = useState<number[] | null>(null);
  const value = rest ?? settings.data?.rest_evenings ?? [2, 3];
  const [bells, setBells] = useState<string | null>(null);
  const bellsText = bells ?? (settings.data?.dumbbells ?? []).join(" ");
  const parsedBells = bellsText.split(/\s+/).map((v) => parseFloat(v.replace(",", "."))).filter((v) => v > 0);
  const save = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      onClose();
      toast({ text: "Semaine enregistrée ✓" });
    },
  });
  return (
    <Sheet title="Ma semaine" onClose={onClose}>
      <div className="section">
        <h3>Soirs sans séance</h3>
        <DayChips value={value} onChange={setRest} />
        <p className="prose muted" style={{ marginTop: 12 }}>Ces soirs-là, l'écran Aujourd'hui propose 20 min de renfo au poids du corps (facultatif) au lieu d'une séance.</p>
      </div>
      <div className="section">
        <h3>Semaine type</h3>
        <p className="prose">Lun A · Mar B · Mer–Jeu renfo léger · Ven C · week-end en bonus.</p>
        <p className="prose muted">Peu importe le jour : l'app suit la rotation A → B → C. Deux séances (ou une + un jour sans) suffisent à tenir la semaine.</p>
      </div>
      <div className="section">
        <h3>Mes haltères (kg)</h3>
        <textarea
          rows={2} aria-label="Charges d'haltères disponibles en kg" value={bellsText}
          onChange={(e) => setBells(e.target.value)}
          style={{ width: "100%", border: 0, background: "transparent", color: "var(--accent)", fontWeight: 600, fontSize: 17, lineHeight: 1.5, resize: "none", fontFamily: "inherit", padding: 0 }}
        />
        <p className="prose muted" style={{ marginTop: 12 }}>Les charges que tu as vraiment, séparées par un espace. Les cibles de progression n'en proposent pas d'autres. Règle les mêmes dans Liftosaur (Réglages › Équipement).</p>
      </div>
      <button className="btn primary block" onClick={() => save.mutate({ rest_evenings: value, dumbbells: parsedBells.length ? parsedBells : undefined })} disabled={save.isPending}>Enregistrer</button>
    </Sheet>
  );
}

const GUIDES: { id: GuideId; label: string }[] = [
  { id: "program", label: "Coller le programme dans Liftosaur" },
  { id: "garmin", label: "Connecter Garmin" },
  { id: "liftosaur", label: "Envoyer ses séances Liftosaur" },
  { id: "yazio", label: "Importer une capture Yazio" },
  { id: "home", label: "Mettre l'app sur l'écran d'accueil" },
  { id: "widget", label: "Widget sur l'écran d'accueil" },
  { id: "weighin", label: "Rappel pesée du matin" },
];

function GuidesSheet({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState<GuideId | null>(null);
  if (open) return <GuideSheet id={open} onClose={() => setOpen(null)} />;
  return (
    <Sheet title="Guides" onClose={onClose}>
      <ul className="checklist section">
        {GUIDES.map((x) => (
          <li key={x.id}><button onClick={() => setOpen(x.id)}><span className="grow">{x.label}</span><span className="chev" aria-hidden>›</span></button></li>
        ))}
      </ul>
      <div className="section">
        <p className="prose muted">L'installation sur le Mac est expliquée pas à pas dans <code>docs/INSTALL.md</code> du projet. Pour revoir l'accueil, touche le bouton ci-dessous.</p>
        <button className="btn small" style={{ marginTop: 12 }} onClick={() => { localStorage.removeItem("rtf27-setup-hidden"); onClose(); }}>Réafficher « Bien démarrer »</button>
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

type Open = null | "notify" | "liftosaur" | "garmin" | "goals" | "backup" | "appearance" | "planning" | "program" | "guides" | "sources" | "access";

export function Settings() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const status = useQuery({ queryKey: ["import-status"], queryFn: api.importStatus });
  const notify = useQuery({ queryKey: ["notify"], queryFn: api.notify });
  const server = useQuery({ queryKey: ["version"], queryFn: api.version, retry: false });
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

      {settings.isError && !settings.data && <LoadError error={settings.error} onRetry={() => settings.refetch()} />}
      <div className="tiles">
        {dash.data && (
          <Tile label="Connexions" className="wide compact" onOpen={() => setOpen("sources")}
            badge={dash.data.sources.some((x) => x.state === "late") ? <span className="badge-dot" aria-label="À vérifier" /> : undefined}>
            <div className="source-chips">
              {dash.data.sources.map((x) => (
                <span key={x.id}><span className={`status-dot ${x.state === "ok" ? "ok" : x.state === "late" ? "late" : ""}`} />{x.label}</span>
              ))}
            </div>
            <div className="muted">
              {dash.data.sources.some((x) => x.state === "late") ? "Une source est silencieuse : touche pour voir." : "Point plein : reçu récemment."}
            </div>
          </Tile>
        )}

        <Tile label="Liftosaur" onOpen={() => setOpen("liftosaur")}>
          <div className="num s" style={{ fontSize: 22, whiteSpace: "nowrap" }}>CSV · JSON</div>
          <div className="muted">{status.data?.server ? "coller ou fichier" : auto ? `auto ${ago(auto.at)}` : status.data?.inbox_ready ? "dossier iCloud prêt" : "Téléchargements"}</div>
        </Tile>

        <Tile label="Garmin" onOpen={() => setOpen("garmin")}>
          <div className="num s" style={{ fontSize: 22 }}><span className={`status-dot ${g?.state === "ok" ? "ok" : ""}`} />{g?.state === "ok" ? "Connecté" : "À connecter"}</div>
          <div className="muted">synchro {ago(g?.last_sync)}</div>
        </Tile>

        <Tile label="Notifications" className="wide compact" onOpen={() => setOpen("notify")}>
          <div className="num s" style={{ fontSize: 22 }}>{notify.data?.channel === "gmail" ? "Gmail" : notify.data?.channel === "ntfy" ? "ntfy" : "Désactivées"}</div>
          <div className="muted">{notify.data?.last_error ? "dernier envoi raté : touche pour voir" : notify.data?.channel && notify.data.channel !== "none" ? "séances, programme à recopier" : "un mail ou une notif après chaque séance"}</div>
        </Tile>

        <Tile label="Objectifs" dark className="wide compact" onOpen={() => setOpen("goals")}>
          <div style={{ display: "flex", gap: 28 }}>
            <div><div className="num">{fmtNum(settings.data?.kcal_target)}</div><div className="muted">kcal / jour</div></div>
            <div><div className="num">{fmtNum(settings.data?.protein_target_g)}<small>g</small></div><div className="muted">protéines</div></div>
          </div>
        </Tile>

        <Tile label="Ma semaine" onOpen={() => setOpen("planning")}>
          <div className="num s" style={{ fontSize: 22 }}>{(settings.data?.rest_evenings ?? []).map((i) => DAYS[i]).join(" · ") || "Aucun"}</div>
          <div className="muted">soirs légers (renfo 20 min)</div>
        </Tile>

        <Tile label="Programme" onOpen={() => setOpen("program")}>
          <div className="num s" style={{ fontSize: 22 }}>A · B · C</div>
          <div className="muted">à coller dans Liftosaur</div>
        </Tile>

        <Tile label="Sauvegarde" onOpen={() => setOpen("backup")}>
          <div className="num s" style={{ fontSize: 22 }}><span className={`status-dot ${dash.data?.last_backup ? "ok" : ""}`} />{dash.data?.last_backup ? fmtDay(dash.data.last_backup) : "Bientôt"}</div>
          <div className="muted">copie quotidienne · export</div>
        </Tile>

        <Tile label="Code d'accès" onOpen={() => setOpen("access")}>
          <div className="num s" style={{ fontSize: 22 }}>{dash.data?.setup.access ? "Activé ✓" : "Pas de code"}</div>
          <div className="muted">{dash.data?.setup.access ? "demandé sur chaque appareil" : "recommandé hors de chez toi"}</div>
        </Tile>

        <Tile label="Guides" onOpen={() => setOpen("guides")}>
          <div className="num s" style={{ fontSize: 22 }}>Pas à pas</div>
          <div className="muted">connexions et installation</div>
        </Tile>

        <Tile label="Apparence" onOpen={() => setOpen("appearance")}>
          <div className="num s" style={{ fontSize: 22 }}>{themeLabel}</div>
        </Tile>

        <Tile label="Version" className="wide compact">
          <div className="num s" style={{ fontSize: 22 }}>v{__APP_VERSION__}</div>
          <div className="muted">
            {server.data == null ? "serveur : vérification…"
              : server.data.version === __APP_VERSION__ ? "à jour : app et serveur identiques"
              : `serveur resté en v${server.data.version} : relance-le (run.sh autostart-off puis autostart)`}
          </div>
        </Tile>
      </div>

      {open === "liftosaur" && <LiftosaurSheet onClose={close} />}
      {open === "notify" && <NotifySheet onClose={close} />}
      {open === "garmin" && <GarminSheet onClose={close} />}
      {open === "goals" && <GoalsSheet onClose={close} />}
      {open === "backup" && <BackupSheet last={dash.data?.last_backup ?? null} icloud={!!status.data?.inbox_ready} server={!!status.data?.server} onClose={close} />}
      {open === "appearance" && <AppearanceSheet onClose={close} />}
      {open === "planning" && <PlanningSheet onClose={close} />}
      {open === "program" && <ProgramSheet onClose={close} />}
      {open === "guides" && <GuidesSheet onClose={close} />}
      {open === "access" && <Sheet title="Code d'accès" onClose={close}><AccessPanel /></Sheet>}
      {open === "sources" && dash.data && <SourcesDetail d={dash.data} onClose={close} />}
    </>
  );
}
