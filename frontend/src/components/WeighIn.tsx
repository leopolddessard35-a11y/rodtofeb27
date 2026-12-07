import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QUEUED_TEXT, api, isQueued } from "../api";
import { fmtDay, fmtNum } from "../format";

const pad = (n: number) => String(n).padStart(2, "0");
const localNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const parseKg = (v: string) => {
  const n = Number(v.replace(",", ".").trim());
  return Number.isFinite(n) && n >= 30 && n <= 200 ? n : null;
};

/** Type a weigh-in (with its time); the day's first one feeds the trend. */
export function WeighInForm() {
  const qc = useQueryClient();
  const [kg, setKg] = useState("");
  const [at, setAt] = useState(localNow);
  const [note, setNote] = useState<string | null>(null);
  const value = parseKg(kg);
  const save = useMutation({
    mutationFn: api.addWeighin,
    onSuccess: (r) => {
      qc.invalidateQueries();
      setNote(isQueued(r) ? `${fmtNum(value ?? 0, 2)} kg ${QUEUED_TEXT}` : `${fmtNum(value ?? 0, 2)} kg enregistré ✓`);
      setKg("");
      setAt(localNow());
    },
    onError: (e: Error) => setNote(e.message),
  });
  return (
    <div className="weighin">
      <div className="weighin-fields">
        <label>
          <span>Poids (kg)</span>
          <input inputMode="decimal" placeholder="62,65" value={kg} onChange={(e) => { setKg(e.target.value.replace(/[^\d.,]/g, "")); setNote(null); }} />
        </label>
        <label>
          <span>Date et heure</span>
          <input type="datetime-local" value={at} max={localNow()} onChange={(e) => setAt(e.target.value)} />
        </label>
      </div>
      <button className="btn primary block" style={{ marginTop: 12 }} disabled={value == null || !at || save.isPending}
        onClick={() => value != null && save.mutate({ weight_kg: value, at })}>
        Enregistrer la pesée
      </button>
      {note && <p className="prose" role="status" style={{ marginTop: 10, fontWeight: 600 }}>{note}</p>}
    </div>
  );
}

export function WeighInList() {
  const qc = useQueryClient();
  const rows = useQuery({ queryKey: ["weighins"], queryFn: api.weighins });
  const del = useMutation({ mutationFn: api.deleteWeighin, onSuccess: () => qc.invalidateQueries() });
  if (!rows.data?.length) return <p className="prose muted">Aucune pesée saisie à la main pour l'instant.</p>;
  return (
    <div className="rows">
      {rows.data.map((w) => (
        <div key={w.id}>
          <span className="grow">
            <div style={{ fontWeight: 600 }}>{fmtNum(w.weight_kg, 2)} kg</div>
            <div className="muted">
              {fmtDay(w.at.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })} · {w.at.slice(11, 16)}
              {w.counts ? " · compte pour la journée" : " · pesée de plus dans la journée"}
            </div>
          </span>
          <button className="btn small ghost" aria-label={`Supprimer la pesée de ${w.at.slice(11, 16)}`} onClick={() => del.mutate(w.id)} disabled={del.isPending}>Supprimer</button>
        </div>
      ))}
    </div>
  );
}
