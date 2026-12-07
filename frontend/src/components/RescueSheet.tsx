import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, isQueued, QUEUED_TEXT } from "../api";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { Icon } from "./Icons";

/** Jour Sans: fatigue, stress, no time. Doing the minimum or resting on purpose both count. */
export function RescueSheet({ onClose, onExpress }: { onClose: () => void; onExpress: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const undo = useMutation({ mutationFn: api.deleteWorkout, onSuccess: () => qc.invalidateQueries() });
  const log = useMutation({
    mutationFn: api.rescue,
    onSuccess: (w, kind) => {
      qc.invalidateQueries();
      onClose();
      const text = kind === "mini" ? "Minimum fait. Le fil n'est pas coupé" : "Repos validé. Il fait partie du plan";
      toast(isQueued(w)
        ? { text: `${text} (${QUEUED_TEXT})` }
        : { text, action: { label: "Annuler", run: () => undo.mutate(w.id) } });
    },
  });
  return (
    <Sheet title="Jour sans" onClose={onClose}>
      <div className="section">
        <p className="prose">Fatigue, stress, pas le temps : ça arrive. Un jour sans ne casse rien. Choisis ce qui est possible aujourd'hui.</p>
      </div>
      <button className="preset" disabled={log.isPending} onClick={() => log.mutate("mini")}>
        <span className="ico" aria-hidden><Icon name="sprout" /></span>
        <span className="stack" style={{ gap: 2, flex: 1 }}>
          <span style={{ fontWeight: 600, fontSize: 17 }}>Le minimum <span className="muted">· 2 min</span></span>
          <span className="muted">10 pompes + 30 s de gainage, où tu veux</span>
        </span>
      </button>
      <button className="preset" disabled={log.isPending} onClick={() => log.mutate("rest")}>
        <span className="ico" aria-hidden><Icon name="moon" /></span>
        <span className="stack" style={{ gap: 2, flex: 1 }}>
          <span style={{ fontWeight: 600, fontSize: 17 }}>Repos validé</span>
          <span className="muted">Je récupère volontairement, et je mange bien</span>
        </span>
      </button>
      <button className="preset" onClick={onExpress}>
        <span className="ico" aria-hidden><Icon name="bolt" /></span>
        <span className="stack" style={{ gap: 2, flex: 1 }}>
          <span style={{ fontWeight: 600, fontSize: 17 }}>Finalement, une express</span>
          <span className="muted">10 minutes sans matériel</span>
        </span>
      </button>
      <div className="section">
        <p className="prose muted">Un jour sans par semaine compte dans « semaine tenue ». Il s'ajoute aux jours actifs.</p>
      </div>
    </Sheet>
  );
}
