import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useAccessKey, withKey } from "../access";
import { AccessPanel } from "./Access";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { copyText } from "../clipboard";

export const PROGRAM_COPIED = "rtf27-program-copied";

export type GuideId = "goals" | "garmin" | "program" | "liftosaur" | "yazio" | "home" | "widget" | "weighin" | "access";

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="steps">
      {items.map((t, i) => <li key={i}><span className="n">{i + 1}</span><span>{t}</span></li>)}
    </ol>
  );
}

/** Email + password, then the 2FA code if Garmin asks for one. Password is never stored. */
export function GarminConnect({ onDone }: { onDone?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ email: "", password: "", code: "" });
  const [mfa, setMfa] = useState(false);
  const ok = () => {
    qc.invalidateQueries();
    toast({ text: "Garmin connecté ✓" });
    onDone?.();
  };
  const login = useMutation({
    mutationFn: api.garminLogin,
    onSuccess: (r) => (r.state === "needs_mfa" ? setMfa(true) : ok()),
    onError: () => {}, // shown in the form
  });
  const code = useMutation({ mutationFn: api.garminMfa, onSuccess: ok, onError: () => {} });
  const err = (login.error ?? code.error) as Error | null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (mfa) code.mutate(f.code.trim());
        else login.mutate({ email: f.email.trim(), password: f.password });
      }}
    >
      <div className="section">
        {!mfa ? (
          <>
            <div className="field">
              <label htmlFor="g-mail" style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>E-mail Garmin</label>
              <input id="g-mail" type="email" placeholder="toi@exemple.fr" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} style={{ width: "auto", flex: "1 1 120px", minWidth: 0 }} />
            </div>
            <div className="field">
              <label htmlFor="g-pw" style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>Mot de passe</label>
              <input id="g-pw" type="password" placeholder="••••••••" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} style={{ width: "auto", flex: "1 1 120px", minWidth: 0 }} />
            </div>
          </>
        ) : (
          <div className="field">
            <label htmlFor="g-code">Code reçu (e-mail ou SMS)</label>
            <input id="g-code" inputMode="numeric" autoComplete="one-time-code" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, "") })} />
          </div>
        )}
      </div>
      {err && <p className="prose" role="alert" style={{ margin: "0 6px 12px", color: "#d23a3a" }}>{err.message}</p>}
      <button className="btn primary block" type="submit" disabled={login.isPending || code.isPending}>
        {login.isPending || code.isPending ? "Connexion… (jusqu'à 1 min)" : mfa ? "Valider le code" : "Se connecter"}
      </button>
      <p className="prose muted" style={{ margin: "12px 6px 0" }}>
        Le mot de passe sert une seule fois et n'est jamais enregistré : seul un jeton de connexion reste sur le Mac.
        Fais-le à la maison (Wi-Fi du Mac).
      </p>
    </form>
  );
}

export function ProgramSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const program = useQuery({ queryKey: ["program"], queryFn: api.program });
  const copied = useMutation({ mutationFn: api.programCopied, onSuccess: () => qc.invalidateQueries() });
  const copy = () => {
    if (!program.data) return;
    localStorage.setItem(PROGRAM_COPIED, "1");
    const ok = copyText(program.data.text);
    if (ok) copied.mutate(program.data.text);
    toast({ text: ok ? "Programme copié ✓" : "Copie impossible : sélectionne le texte en bas" });
  };
  const changes = program.data?.update?.changes ?? [];
  return (
    <Sheet title="Programme Liftosaur" onClose={onClose}>
      <div className="section">
        <p className="prose">3 séances haut du corps en rotation (A → B → C) + un renfo de 20 min pour les soirs légers. Zéro jambes, zéro cardio.</p>
        <button className="btn primary block" style={{ marginTop: 14 }} onClick={copy} disabled={!program.data}>Copier le programme</button>
      </div>
      {changes.length > 0 && (
        <div className="section">
          <h3><span className="dot-inline" aria-hidden />Nouvelles cibles depuis ta dernière copie</h3>
          <ul className="exlist">{changes.map((c, i) => (
            <li key={i}><span><span className="fr">{c.label}</span><span className="en">{c.day}</span></span><span className="sch"><s className="muted">{c.before}</s> → <b>{c.after}</b></span></li>
          ))}</ul>
          <p className="prose muted" style={{ marginTop: 10 }}>Copie le programme puis remplace-le dans Liftosaur (mode texte). Tes séances passées restent dans l'historique.</p>
        </div>
      )}
      <div className="section">
        <h3>Le coller dans Liftosaur (iPhone)</h3>
        <Steps items={[
          "Copie le programme avec le bouton ci-dessus.",
          <>Dans Liftosaur : onglet <strong>Programme</strong> › <strong>Créer un programme</strong>, nomme-le « RoadToFeb27 ».</>,
          <>Passe en mode texte (<strong>Full program</strong>), efface le contenu et colle.</>,
          "Enregistre, puis choisis ce programme comme programme actif.",
          "Après chaque séance importée, l'app recalcule les cibles (une rep de plus, puis l'haltère suivant que tu possèdes) et te signale avec un point orange quand il faut recopier le programme.",
        ]} />
      </div>
      {program.data?.days.map((d) => (
        <div className="section" key={d.name}>
          <h3>{d.name}</h3>
          <ul className="exlist">{d.exercises.map((e, i) => (
            <li key={i}><span><span className="fr">{e.label}</span><span className="en">{e.name}</span></span><span className="sch">{e.scheme}</span></li>
          ))}</ul>
        </div>
      ))}
      {program.data && (
        <details className="section">
          <summary className="muted">Voir le texte brut</summary>
          <pre className="code">{program.data.text}</pre>
        </details>
      )}
      {program.isError && <p className="prose muted">Programme introuvable : mets l'app à jour.</p>}
    </Sheet>
  );
}

const TITLES: Record<GuideId, string> = {
  goals: "Tes objectifs",
  garmin: "Connecter Garmin",
  program: "Programme Liftosaur",
  liftosaur: "Envoyer tes séances",
  yazio: "Capture Yazio",
  home: "Sur l'écran d'accueil",
  widget: "Widget iPhone",
  weighin: "Rappel pesée",
  access: "Code d'accès",
};

function CopyButton({ label, text, done }: { label: string; text: string | undefined; done: string }) {
  const toast = useToast();
  return (
    <button className="btn primary block" style={{ marginTop: 14 }} disabled={!text}
      onClick={() => text && toast({ text: copyText(text) ? done : "Copie impossible" })}>
      {label}
    </button>
  );
}

function WidgetScriptCopy() {
  const script = useQuery({ queryKey: ["widget-script"], queryFn: () => fetch("/api/widget/script").then((r) => r.text()), staleTime: Infinity });
  return <CopyButton label="Copier le script du widget" done="Script copié ✓" text={script.data} />;
}

export function GuideSheet({ id, onClose, onGoals }: { id: GuideId; onClose: () => void; onGoals?: () => void }) {
  if (id === "program") return <ProgramSheet onClose={onClose} />;
  const key = useAccessKey();
  const weighinUrl = withKey(`${window.location.origin}/api/reminders/weighin`, key);
  return (
    <Sheet title={TITLES[id]} onClose={onClose}>
      {id === "goals" && (
        <div className="section">
          <Steps items={[
            "Ouvre Yazio et regarde ton objectif calorique du jour.",
            "Entre le même chiffre ici : l'app le comparera à ce que tu manges vraiment.",
            "Protéines : environ 1,8 g par kg de poids suffit.",
          ]} />
          {onGoals && <button className="btn primary block" style={{ marginTop: 14 }} onClick={onGoals}>Entrer mes objectifs</button>}
        </div>
      )}
      {id === "garmin" && (
        <>
          <div className="section">
            <p className="prose">Poids, pas, sommeil et Body Battery arrivent tout seuls, chaque heure. Une seule connexion suffit.</p>
          </div>
          <GarminConnect onDone={onClose} />
          <div className="section" style={{ marginTop: 12 }}>
            <h3>Si ça bloque</h3>
            <p className="prose muted">Sur le Mac, dans le Terminal : <code>./run.sh garmin-login</code>. Même résultat.</p>
          </div>
        </>
      )}
      {id === "liftosaur" && (
        <>
          <div className="section">
            <h3>Après une séance (30 s)</h3>
            <Steps items={[
              <>Liftosaur › <strong>Réglages</strong> › <strong>Exporter en CSV</strong> (ou <strong>Sauvegarde JSON</strong>).</>,
              <>Partager › <strong>Enregistrer dans Fichiers</strong> › <strong>iCloud Drive › RoadToFeb27</strong>.</>,
              "C'est tout : le Mac récupère le fichier en moins de 5 minutes.",
            ]} />
          </div>
          <div className="section">
            <h3>Plus simple encore</h3>
            <p className="prose muted">Réglages › Liftosaur : tu peux aussi déposer le fichier directement depuis le Mac. Les séances déjà connues ne sont jamais doublées.</p>
          </div>
        </>
      )}
      {id === "yazio" && (
        <div className="section">
          <h3>Une capture par jour</h3>
          <Steps items={[
            <>Dans Yazio, ouvre le <strong>Journal</strong> du jour et fais une capture d'écran du résumé (calories et macros).</>,
            <>Ici, onglet Nutrition › <strong>Importer une capture de Yazio</strong>, puis choisis-la.</>,
            "L'app lit les chiffres et oublie la photo. Une journée déjà présente est remplacée.",
          ]} />
        </div>
      )}
      {id === "widget" && (
        <>
          <div className="section">
            <p className="prose">Jours restants, séance du jour, semaine et calories, directement sur l'écran d'accueil.</p>
            <WidgetScriptCopy />
          </div>
          <div className="section">
            <h3>Installer (5 min)</h3>
            <Steps items={[
              <>Installe l'app gratuite <strong>Scriptable</strong> (App Store). Les widgets Raccourcis ne savent pas afficher de chiffres.</>,
              <>Copie le script ci-dessus (l'adresse de ton Mac est déjà dedans).</>,
              <>Scriptable › <strong>+</strong> › colle › renomme-le « RoadToFeb27 » › ▶︎ pour tester.</>,
              <>Écran d'accueil › appui long › <strong>+</strong> › <strong>Scriptable</strong> › petite ou moyenne taille.</>,
              <>Appui long sur le widget › <strong>Modifier le widget</strong> › Script : <strong>RoadToFeb27</strong>.</>,
            ]} />
            <p className="prose muted" style={{ marginTop: 12 }}>Hors de la maison, il garde les dernières valeurs (« hors ligne »). iOS le rafraîchit toutes les 15 à 30 min environ.</p>
          </div>
        </>
      )}
      {id === "weighin" && (
        <>
          <div className="section">
            <p className="prose">Une notification le matin, seulement si aucune pesée n'est arrivée depuis 3 jours. Sinon, silence.</p>
          </div>
          <div className="section">
            <h3>Le raccourci (3 min)</h3>
            <Steps items={[
              <>Raccourcis › <strong>+</strong> › « Rappel pesée ». Action <strong>Obtenir le contenu de l'URL</strong> avec l'adresse ci-dessous.</>,
              <><strong>Obtenir la valeur du dictionnaire</strong> : clé <code>message</code>.</>,
              <><strong>Si</strong> Valeur du dictionnaire <strong>a une valeur</strong> › <strong>Afficher la notification</strong>.</>,
              <>Automatisation › Heure de la journée › <strong>7:30</strong> › Exécuter immédiatement › « Rappel pesée ».</>,
            ]} />
          </div>
          <div className="section">
            <h3>Adresse à coller</h3>
            <p className="prose" style={{ wordBreak: "break-all", fontWeight: 600 }}>{weighinUrl}</p>
            <CopyButton label="Copier l'adresse" done="Adresse copiée" text={weighinUrl} />
          </div>
        </>
      )}
      {id === "access" && <AccessPanel />}
      {id === "home" && (
        <div className="section">
          <Steps items={[
            <>Dans Safari, ouvre cette page (adresse <strong>{window.location.host}</strong>).</>,
            <>Touche <strong>Partager</strong> (le carré avec la flèche).</>,
            <><strong>Sur l'écran d'accueil</strong> › Ajouter.</>,
            "Lance l'app depuis la nouvelle icône : plein écran, comme une vraie app. Pareil sur l'iPad.",
          ]} />
          {isStandalone() && <p className="prose" style={{ marginTop: 12, fontWeight: 600 }}>C'est déjà fait sur cet appareil ✓</p>}
        </div>
      )}
    </Sheet>
  );
}
