import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { fmtDay, isoToday } from "../format";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export function CompensationSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const presets = useQuery({ queryKey: ["presets"], queryFn: api.presets, staleTime: Infinity });
  const today = isoToday();
  const [date, setDate] = useState(today);
  const [easy, setEasy] = useState(false);

  const undo = useMutation({
    mutationFn: api.deleteWorkout,
    onSuccess: () => qc.invalidateQueries(),
  });
  const log = useMutation({
    mutationFn: api.logCompensation,
    onSuccess: (w) => {
      qc.invalidateQueries();
      onClose();
      toast({
        text: `${w.label?.split(" · ")[0] ?? "Séance"} enregistrée 💪`,
        action: { label: "Annuler", run: () => undo.mutate(w.id) },
      });
    },
  });

  const dayChoices = [
    { iso: today, label: "Aujourd'hui" },
    { iso: shift(today, -1), label: "Hier" },
    { iso: shift(today, -2), label: fmtDay(shift(today, -2), { weekday: "short", day: "numeric" }) },
  ];

  return (
    <Sheet title="Séance compensation" onClose={onClose}>
      <p className="sub" style={{ margin: "0 4px 14px" }}>
        Un clic suffit. Même 10 minutes comptent pour ta semaine.
      </p>
      <div className="segmented" style={{ marginBottom: 10 }} role="group" aria-label="Jour de la séance">
        {dayChoices.map((d) => (
          <button key={d.iso} aria-pressed={date === d.iso} onClick={() => setDate(d.iso)}>
            {d.label}
          </button>
        ))}
        <label style={{ position: "relative", flex: 1, display: "grid" }}>
          <button
            aria-pressed={!dayChoices.some((d) => d.iso === date)}
            tabIndex={-1}
            style={{ pointerEvents: "none" }}
          >
            {dayChoices.some((d) => d.iso === date) ? "Autre…" : fmtDay(date)}
          </button>
          <input
            type="date" value={date} max={today} aria-label="Choisir une autre date"
            onChange={(e) => e.target.value && setDate(e.target.value)}
            style={{ position: "absolute", inset: 0, opacity: 0, width: "100%" }}
          />
        </label>
      </div>
      <div className="segmented" style={{ marginBottom: 16 }} role="group" aria-label="Intensité">
        <button aria-pressed={!easy} onClick={() => setEasy(false)}>Proche de l'échec</button>
        <button aria-pressed={easy} onClick={() => setEasy(true)}>Facile (compte ½)</button>
      </div>
      {presets.isLoading && <div className="skeleton" style={{ height: 220 }} />}
      {presets.data?.map((p) => (
        <button
          key={p.id} className="preset" disabled={log.isPending}
          onClick={() => log.mutate({ preset_id: p.id, date, effort: easy ? "easy" : "hard" })}
        >
          <span className="emoji" aria-hidden>{p.emoji}</span>
          <span className="stack grow" style={{ gap: 2, flex: 1 }}>
            <span className="title" style={{ fontWeight: 600 }}>{p.name} <span className="sub">· {p.duration}</span></span>
            <span className="foot">
              {p.exercises.map((e) => `${e.sets}× ${e.name.toLowerCase()}`).join(" · ")}
            </span>
          </span>
          <span className="chevron" aria-hidden>+</span>
        </button>
      ))}
      {log.isError && <p className="foot" style={{ color: "var(--pink)" }}>{(log.error as Error).message}</p>}
    </Sheet>
  );
}
