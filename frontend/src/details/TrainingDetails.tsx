import { ClaudeButton } from "../components/ClaudeButton";
import { chartAnim } from "../motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard, KeyLift } from "../api";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { MUSCLES, fmtDay, fmtNum } from "../format";
import { ChartBox, tooltipStyle } from "./charts";
import { Icon } from "../components/Icons";

const axis = { tickLine: false, axisLine: false, tick: { fontSize: 11 } } as const;

export function VolumeDetail({ d, onClose }: { d: Dashboard; onClose: () => void }) {
  const [m, setM] = useState<(typeof MUSCLES)[number]["key"]>("pecs");
  const muscle = MUSCLES.find((x) => x.key === m)!;
  const total = MUSCLES.reduce((s, x) => s + (d.volume_week[x.key] ?? 0), 0);
  return (
    <Sheet title="Volume" onClose={onClose}>
      <div className="section">
        <div className="num">{fmtNum(total, total % 1 ? 1 : 0)}<small>séries efficaces cette semaine</small></div>
      </div>
      <div className="section rows">
        {MUSCLES.map((x) => (
          <div key={x.key}>
            <span className="status-dot" style={{ background: x.color }} />
            <span className="grow">{x.label}</span>
            <span className="v">{fmtNum(d.volume_week[x.key], d.volume_week[x.key] % 1 ? 1 : 0)}</span>
          </div>
        ))}
      </div>
      <div className="section">
        <h3>8 dernières semaines</h3>
        <div className="segmented" role="group" aria-label="Muscle" style={{ marginBottom: 12 }}>
          {MUSCLES.map((x) => (
            <button key={x.key} aria-pressed={m === x.key} onClick={() => setM(x.key)}>{x.label}</button>
          ))}
        </div>
        <ChartBox height={170}>
          <BarChart data={d.volume_history}>
            <XAxis dataKey="week_start" tickFormatter={(v) => fmtDay(v)} {...axis} />
            <YAxis width={28} allowDecimals={false} {...axis} />
            <Tooltip {...tooltipStyle} labelFormatter={(v) => `Semaine du ${fmtDay(String(v))}`} formatter={(v: number) => [fmtNum(v, 1), "séries"]} />
            <Bar dataKey={m} fill={muscle.color} radius={[8, 8, 8, 8]} maxBarSize={26} {...chartAnim()} />
          </BarChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>Comment ça compte</h3>
        <p className="prose">Une série compte si elle est sérieuse (pas d'échauffement, RPE 6 ou plus). Le muscle principal compte pour 1, les muscles d'appoint pour ½.</p>
        <p className="prose muted">Repère : 10 à 20 séries par muscle et par semaine pour prendre du muscle. En déplacement, viser la moitié suffit à garder l'acquis.</p>
      </div>
    </Sheet>
  );
}

const bestLabel = (b: { weight_kg: number | null; reps: number }) =>
  `${b.weight_kg ? `${fmtNum(b.weight_kg, b.weight_kg % 1 ? 1 : 0)} kg` : "PDC"} × ${b.reps}`;

export function LiftDetail({ l, onClose }: { l: KeyLift; onClose: () => void }) {
  const s = l.sessions;
  const last = s[s.length - 1];
  const best = s.reduce((a, x) => (x.e1rm > a ? x.e1rm : a), 0);
  return (
    <Sheet title={l.label} onClose={onClose}>
      <div className="section">
        <div className="num">{last ? bestLabel(last.best_set) : "—"}</div>
        <div className="muted" style={{ marginTop: 6 }}>
          {last ? `Dernière séance · ${fmtDay(last.date, { weekday: "long", day: "numeric", month: "short" })}` : "Pas encore de séance"}
        </div>
      </div>
      {l.next && (
        <div className="section">
          <h3>Prochaine cible</h3>
          <div className="num s" style={{ color: "var(--accent)" }}>{l.next.text}</div>
          <p className="prose muted" style={{ marginTop: 8 }}>
            {l.next.kind === "weight"
              ? `Toutes les séries au sommet (${l.range[1]} reps) : on monte la charge et on repart à ${l.range[0]}.`
              : `+1 rep sur ta série la plus faible, même charge. Fourchette ${l.range[0]}–${l.range[1]} reps.`}
          </p>
          {l.next_by_type && Object.keys(l.next_by_type).length > 0 && (
            <p className="prose muted" style={{ marginTop: 4 }}>
              Selon la séance : {Object.entries(l.next_by_type).map(([k, v]) => `${k} → ${v}`).join(" · ")}
            </p>
          )}
        </div>
      )}
      {l.stalled && (
        <div className="section">
          <h3>Stable depuis trois séances</h3>
          <p className="prose">Trois séances du même type sans record. Rien de grave : vise juste +1 rep à la prochaine, ou garde la charge et soigne l'exécution.</p>
        </div>
      )}
      {s.length > 1 && (
        <div className="section">
          <h3>Force estimée (1RM)</h3>
          <ChartBox height={180}>
            <LineChart data={s}>
              <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v)} minTickGap={30} {...axis} />
              <YAxis width={36} domain={["dataMin - 2", "dataMax + 2"]} tickFormatter={(v) => fmtNum(v)} {...axis} />
              <Tooltip {...tooltipStyle} labelFormatter={(v) => fmtDay(String(v))} formatter={(v: number) => [`${fmtNum(v, 1)} kg`, "1RM estimé"]} />
              <Line dataKey="e1rm" type="monotone" stroke="var(--caramel)" strokeWidth={3.5} dot={{ r: 3.5, fill: "var(--caramel)", strokeWidth: 0 }} {...chartAnim()} />
            </LineChart>
          </ChartBox>
          <p className="prose muted" style={{ marginTop: 6 }}>Record : {fmtNum(best, 1)} kg. Le 1RM estimé combine charge et répétitions, pour comparer des séances différentes.</p>
        </div>
      )}
      <div className="section rows">
        {[...s].reverse().slice(0, 8).map((x) => (
          <div key={x.date}>
            <span className="grow">{fmtDay(x.date, { weekday: "short", day: "numeric", month: "short" })}</span>
            <span className="v">{bestLabel(x.best_set)}</span>
          </div>
        ))}
        {s.length === 0 && <div className="muted">Les séances Liftosaur apparaîtront ici.</div>}
      </div>
    </Sheet>
  );
}

export function SessionsDetail({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const workouts = useQuery({ queryKey: ["workouts"], queryFn: () => api.workouts(40) });
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [claudeId, setClaudeId] = useState<number | null>(null);
  const del = useMutation({
    mutationFn: api.deleteWorkout,
    onSuccess: () => {
      qc.invalidateQueries();
      setConfirmId(null);
      toast({ text: "Séance retirée" });
    },
  });
  return (
    <Sheet title="Séances" onClose={onClose}>
      <div className="section rows">
        {!!workouts.data?.length && <p className="prose muted" style={{ margin: "0 0 8px" }}>Retirer une séance l'enlève aussi des futurs imports : elle ne reviendra pas.</p>}
        {workouts.data?.length === 0 && <div className="muted">Aucune séance. Exporte Liftosaur ou lance une séance express.</div>}
        {workouts.data?.map((w) => (
          <div key={w.id}>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{fmtDay(w.date, { weekday: "short", day: "numeric", month: "short" })}</div>
              <div className="muted ellipsis">
                {w.source === "compensation" ? <><Icon name="bolt" /> {w.label}</> : w.source === "rescue" ? <><Icon name="moon" /> {w.label}</> : w.label || w.exercises.map((e) => e.name).join(" · ")}
              </div>
            </span>
            {confirmId === w.id ? (
              <>
                <button className="btn small danger" onClick={() => del.mutate(w.id)} disabled={del.isPending}>Retirer</button>
                <button className="btn small ghost" onClick={() => setConfirmId(null)}>Garder</button>
              </>
            ) : (
              <>
                {w.source === "liftosaur" && (claudeId === w.id
                  ? <ClaudeButton workoutId={w.id} />
                  : <button className="btn small ghost" aria-label={`Préparer la séance du ${fmtDay(w.date)} pour Claude`} onClick={() => setClaudeId(w.id)}>Claude</button>)}
                <button className="btn small ghost" aria-label={`Retirer la séance du ${fmtDay(w.date)}`} onClick={() => setConfirmId(w.id)}>Retirer</button>
              </>
            )}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
