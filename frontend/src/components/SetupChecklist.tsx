import { useState } from "react";
import type { Dashboard } from "../api";
import { GuideSheet, isStandalone, type GuideId } from "../details/Guides";

const KEY = "rtf27-setup-hidden";
const PROGRAM_KEY = "rtf27-program-copied";

/** "Bien démarrer": one line per connection, each opening its step-by-step guide. */
export function SetupChecklist({ d, onGoals }: { d: Dashboard; onGoals: () => void }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === "1");
  const [open, setOpen] = useState<GuideId | null>(null);
  const [programDone, setProgramDone] = useState(() => localStorage.getItem(PROGRAM_KEY) === "1");
  const s = d.setup;
  const steps: { id: GuideId; label: string; done: boolean }[] = [
    { id: "goals", label: "Objectifs calories et protéines", done: s.goals },
    { id: "program", label: "Programme collé dans Liftosaur", done: programDone || s.liftosaur },
    { id: "garmin", label: "Garmin connecté", done: s.garmin },
    { id: "liftosaur", label: "Première séance envoyée", done: s.liftosaur },
    { id: "yazio", label: "Raccourci Yazio", done: s.yazio },
    { id: "home", label: "App sur l'écran d'accueil", done: isStandalone() },
  ];
  const left = steps.filter((x) => !x.done).length;
  if (hidden || left === 0) return null;

  const openStep = (id: GuideId) => {
    if (id === "program") {
      localStorage.setItem(PROGRAM_KEY, "1");
      setProgramDone(true);
    }
    setOpen(id);
  };

  return (
    <section className="tile wide full setup">
      <div className="top">
        <span className="label">Bien démarrer · {steps.length - left}/{steps.length}</span>
        <button className="btn small ghost" onClick={() => { localStorage.setItem(KEY, "1"); setHidden(true); }}>Masquer</button>
      </div>
      <div className="meter" aria-hidden><span style={{ width: `${((steps.length - left) / steps.length) * 100}%` }} /></div>
      <ul className="checklist">
        {steps.map((x) => (
          <li key={x.id}>
            <button onClick={() => openStep(x.id)} className={x.done ? "done" : ""}>
              <span className="check" aria-hidden>{x.done ? "✓" : ""}</span>
              <span className="grow">{x.label}</span>
              <span className="chev" aria-hidden>›</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <GuideSheet id={open} onClose={() => setOpen(null)} onGoals={() => { setOpen(null); onGoals(); }} />}
    </section>
  );
}
