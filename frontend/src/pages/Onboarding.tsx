import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Sheet } from "../components/Sheet";

export const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export function DayChips({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="daychips" role="group" aria-label="Soirs légers">
      {DAYS.map((d, i) => (
        <button key={d} type="button" aria-pressed={value.includes(i)}
          onClick={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort())}>
          {d}
        </button>
      ))}
    </div>
  );
}

const STEPS = 4;

export function Onboarding({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ kcal: "", weight: "", protein: "" });
  const [rest, setRest] = useState<number[]>([2, 3]);
  const suggested = f.weight ? Math.round(Number(f.weight) * 1.8) : null;
  const save = useMutation({
    mutationFn: api.saveSettings,
    onSuccess: () => {
      qc.invalidateQueries();
      setStep(3);
    },
    onError: () => {}, // shown under the button
  });
  const digits = (v: string) => v.replace(/[^\d.,]/g, "").replace(",", ".");
  const finish = () =>
    save.mutate({
      kcal_target: Number(f.kcal),
      start_weight_kg: f.weight ? Number(f.weight) : undefined,
      protein_target_g: Number(f.protein) || suggested || undefined,
      rest_evenings: rest,
    });

  return (
    <Sheet title={["Bienvenue", "Tes objectifs", "Ta semaine", "Prochaines étapes"][step]} onClose={onDone}>
      <div className="dots" aria-label={`Étape ${step + 1} sur ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i <= step ? "on" : ""} />)}
      </div>

      {step === 0 && (
        <>
          <div className="section">
            <p className="prose" style={{ fontWeight: 600 }}>Objectif : prendre du muscle sur le haut du corps d'ici le 1er février, et garder chaque kilo gagné.</p>
            <p className="prose">Ici, pas de série à ne pas casser. On compte ce que tu fais : deux séances par semaine suffisent, même deux express de 10 minutes.</p>
            <p className="prose muted">Jambes et cardio sont en pause pour ménager l'ischio. Tout le reste se fait avec tes haltères, la barre et les élastiques.</p>
          </div>
          <button className="btn primary block" onClick={() => setStep(1)}>Commencer</button>
        </>
      )}

      {step === 1 && (
        <form onSubmit={(e) => { e.preventDefault(); setStep(2); }}>
          <div className="section">
            <div className="field">
              <label htmlFor="o-kcal">Objectif Yazio (kcal)</label>
              <input id="o-kcal" inputMode="numeric" required placeholder="2 700" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="field">
              <label htmlFor="o-w">Poids actuel (kg)</label>
              <input id="o-w" inputMode="decimal" placeholder="64" value={f.weight} onChange={(e) => setF({ ...f, weight: digits(e.target.value) })} />
            </div>
            <div className="field">
              <label htmlFor="o-p">Protéines (g/jour)</label>
              <input id="o-p" inputMode="numeric" placeholder={suggested ? String(suggested) : "120"} value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value.replace(/\D/g, "") })} />
            </div>
          </div>
          <p className="prose muted" style={{ margin: "0 6px 14px" }}>Reprends le chiffre de Yazio. L'app proposera elle-même de l'ajuster selon ta courbe de poids.</p>
          <button className="btn primary block" type="submit" disabled={!f.kcal}>Continuer</button>
        </form>
      )}

      {step === 2 && (
        <>
          <div className="section">
            <h3>Soirs sans séance</h3>
            <DayChips value={rest} onChange={setRest} />
            <p className="prose muted" style={{ marginTop: 12 }}>Ces soirs-là, l'app propose seulement 20 minutes de renfo au poids du corps, facultatif. Les autres jours, la séance suivante du programme (A → B → C).</p>
          </div>
          <button className="btn primary block" onClick={finish} disabled={save.isPending}>Enregistrer</button>
          {save.isError && <p className="prose" role="alert" style={{ color: "#d23a3a", margin: "10px 6px" }}>{(save.error as Error).message}</p>}
        </>
      )}

      {step === 3 && (
        <>
          <div className="section">
            <p className="prose" style={{ fontWeight: 600 }}>C'est enregistré ✓</p>
            <p className="prose">Sur l'écran Aujourd'hui, la carte « Bien démarrer » te guide pas à pas :</p>
            <ul className="plain">
              <li>coller le programme dans Liftosaur</li>
              <li>connecter Garmin (1 minute)</li>
              <li>envoyer ta première séance</li>
              <li>importer une capture de Yazio</li>
              <li>mettre l'app sur l'écran d'accueil</li>
            </ul>
          </div>
          <button className="btn primary block" onClick={onDone}>Voir mon tableau de bord</button>
        </>
      )}
    </Sheet>
  );
}
