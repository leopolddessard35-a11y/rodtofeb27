import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, type NotifyConfig } from "../api";
import { copyText } from "../clipboard";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { Steps } from "./Guides";

const CHANNELS: { id: NotifyConfig["channel"]; label: string }[] = [
  { id: "gmail", label: "Gmail" },
  { id: "ntfy", label: "ntfy" },
  { id: "none", label: "Aucune" },
];
const EVENTS: { id: keyof NotifyConfig["events"]; label: string; hint: string }[] = [
  { id: "session", label: "Séance importée", hint: "avec le message prêt pour Claude (Gmail)" },
  { id: "program", label: "Programme à recopier", hint: "quand de nouvelles cibles apparaissent" },
  { id: "weighin", label: "Rappel pesée", hint: "le matin, après 3 jours sans pesée" },
  { id: "backup", label: "Sauvegarde par mail", hint: "une copie de tes données chaque semaine (Gmail)" },
];

export function NotifySheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const cfg = useQuery({ queryKey: ["notify"], queryFn: api.notify });
  const [form, setForm] = useState<NotifyConfig | null>(null);
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (cfg.data && !form) setForm(cfg.data);
  }, [cfg.data, form]);
  const save = useMutation({
    mutationFn: api.saveNotify,
    onSuccess: (c) => {
      qc.setQueryData(["notify"], c);
      setForm(c);
      setPassword("");
      toast({ text: "Notifications enregistrées ✓" });
    },
    onError: (e: Error) => toast({ text: e.message }),
  });
  const test = useMutation({
    mutationFn: api.testNotify,
    onSuccess: () => toast({ text: "Message de test envoyé ✓" }),
    onError: (e: Error) => toast({ text: e.message }),
  });
  if (!form) return <Sheet title="Notifications" onClose={onClose}><p className="prose muted">Chargement…</p></Sheet>;
  const set = (patch: Partial<NotifyConfig>) => setForm({ ...form, ...patch });
  const payload = () => ({
    channel: form.channel, gmail_user: form.gmail_user, gmail_to: form.gmail_to, events: form.events,
    ...(password ? { gmail_password: password } : {}),
  });
  const submit = () => save.mutate(payload());
  // the test uses what is on screen: save first
  const sendTest = async () => {
    try {
      await save.mutateAsync(payload());
      test.mutate();
    } catch {
      /* error already shown */
    }
  };
  return (
    <Sheet title="Notifications" onClose={onClose}>
      <div className="section">
        <div className="segmented" role="group" aria-label="Canal">
          {CHANNELS.map((c) => (
            <button key={c.id} aria-pressed={form.channel === c.id} onClick={() => set({ channel: c.id })}>{c.label}</button>
          ))}
        </div>
        <p className="prose muted" style={{ marginTop: 12 }}>Le Mac envoie les messages lui-même, gratuitement, quand il est allumé.</p>
      </div>

      {form.channel === "gmail" && (
        <div className="section">
          <h3>Gmail</h3>
          <div className="form-col">
            <label><span>Adresse Gmail</span>
              <input type="email" autoComplete="email" inputMode="email" placeholder="toi@gmail.com" value={form.gmail_user} onChange={(e) => set({ gmail_user: e.target.value })} />
            </label>
            <label><span>Mot de passe d'application</span>
              <input type="password" autoComplete="off" placeholder={form.has_password ? "enregistré · laisse vide pour le garder" : "16 lettres"} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label><span>Envoyer à (facultatif)</span>
              <input type="email" inputMode="email" placeholder="la même adresse" value={form.gmail_to} onChange={(e) => set({ gmail_to: e.target.value })} />
            </label>
          </div>
          <Steps items={[
            <>Il faut la <strong>validation en deux étapes</strong> sur ton compte Google.</>,
            <>Sur <strong>myaccount.google.com/apppasswords</strong>, crée un mot de passe nommé « RoadToFeb27 ».</>,
            "Colle les 16 lettres ci-dessus. Ce n'est pas ton mot de passe Gmail : il ne sert qu'à envoyer, et tu peux le révoquer à tout moment.",
          ]} />
          <p className="prose muted" style={{ marginTop: 8 }}>Le mot de passe reste dans la base de ton Mac et n'est jamais réaffiché.</p>
        </div>
      )}

      {form.channel === "ntfy" && (
        <div className="section">
          <h3>ntfy</h3>
          <Steps items={[
            <>Installe l'app gratuite <strong>ntfy</strong> sur l'iPhone (App Store).</>,
            <>Touche <strong>+</strong> et abonne-toi au sujet ci-dessous (serveur par défaut ntfy.sh).</>,
            "Garde ce nom pour toi : quiconque le connaît peut lire les messages.",
          ]} />
          <button className="btn small" style={{ marginTop: 10 }} onClick={() => toast({ text: copyText(form.ntfy_topic) ? "Sujet copié ✓" : "Copie impossible" })}>
            Copier le sujet · {form.ntfy_topic}
          </button>
        </div>
      )}

      {form.channel !== "none" && (
        <div className="section rows">
          {EVENTS.filter((ev) => ev.id !== "backup" || form.channel === "gmail").map((ev) => (
            <div key={ev.id}>
              <span className="grow"><div style={{ fontWeight: 600 }}>{ev.label}</div><div className="muted">{ev.hint}</div></span>
              <button
                role="switch" aria-checked={form.events[ev.id]} aria-label={ev.label}
                className={`toggle ${form.events[ev.id] ? "on" : ""}`} style={{ border: 0 }}
                onClick={() => set({ events: { ...form.events, [ev.id]: !form.events[ev.id] } })}
              />
            </div>
          ))}
        </div>
      )}

      <div className="section">
        <button className="btn primary block" onClick={submit} disabled={save.isPending}>Enregistrer</button>
        {form.channel !== "none" && (
          <button className="btn block ghost" style={{ marginTop: 8 }} onClick={sendTest} disabled={test.isPending || save.isPending}>
            {test.isPending ? "Envoi…" : "Envoyer un test"}
          </button>
        )}
        {cfg.data?.last_error && <p className="prose" style={{ marginTop: 10, color: "var(--accent)" }}>Dernier envoi raté : {cfg.data.last_error}</p>}
        {cfg.data?.last_sent && <p className="prose muted" style={{ marginTop: 6 }}>Dernier message : {cfg.data.last_sent.replace("T", " à ")}</p>}
      </div>
    </Sheet>
  );
}
