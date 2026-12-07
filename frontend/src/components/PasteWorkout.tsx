import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, isQueued, type ImportResult } from "../api";
import { ClaudeButton } from "./ClaudeButton";

const summary = (r: ImportResult) => {
  if (!r.workouts_added) return "Déjà importée, rien à faire.";
  const s = r.workouts_added > 1 ? "s" : "";
  return `${r.workouts_added} séance${s} ajoutée${s} · ${r.sets_added} séries ✓`;
};

/** Paste Liftosaur's end-of-workout "Copy as Text" and import it. */
export function PasteWorkout({ onDone }: { onDone?: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [lastId, setLastId] = useState<number | null>(null);
  const send = useMutation({
    mutationFn: api.importLiftosaurText,
    onSuccess: (r) => {
      qc.invalidateQueries();
      if (isQueued(r)) {
        setText("");
        setLastId(null);
        setNote("Séance gardée sur l'iPhone : elle sera importée dès que le Mac répond.");
        return;
      }
      setNote(summary(r));
      setLastId(r.workout_ids?.length ? r.workout_ids[r.workout_ids.length - 1] : null);
      if (r.workouts_added) {
        setText("");
        onDone?.();
      }
    },
    onError: (e: Error) => setNote(e.message),
  });
  const canRead = typeof navigator !== "undefined" && !!navigator.clipboard?.readText;
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) {
        setText(t);
        setNote(null);
      }
    } catch {
      setNote("Accès au presse-papiers refusé : appuie longuement dans le cadre puis « Coller ».");
    }
  };
  return (
    <div className="paste">
      <textarea
        className="paste-box" rows={6} aria-label="Texte de la séance" value={text}
        placeholder="Colle ici le texte de Liftosaur (Copy as Text)"
        onChange={(e) => { setText(e.target.value); setNote(null); }}
      />
      <div className="paste-actions">
        {canRead && <button type="button" className="btn small ghost" onClick={paste}>Coller</button>}
        <button type="button" className="btn small primary" disabled={!text.trim() || send.isPending} onClick={() => send.mutate(text)}>
          {send.isPending ? "Import…" : "Importer"}
        </button>
      </div>
      {note && <p className="prose" role="status" style={{ marginTop: 10, fontWeight: 600 }}>{note}</p>}
      {lastId != null && (
        <div className="paste-claude">
          <span className="muted">Une analyse par Claude ?</span>
          <ClaudeButton workoutId={lastId} />
        </div>
      )}
    </div>
  );
}
