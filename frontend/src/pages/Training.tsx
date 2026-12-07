import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import type { KeyLift } from "../api";
import { CountUp } from "../components/CountUp";
import { Spark } from "../components/Spark";
import { LoadError } from "../components/LoadError";
import { Tile } from "../components/Tile";
import { ProgramSheet } from "../details/Guides";
import { BodyMap } from "../components/BodyMap";
import { PasteWorkout } from "../components/PasteWorkout";
import { Sheet } from "../components/Sheet";
import { FatigueDetail } from "../details/FatigueDetail";
import { statusText } from "../fatigue";
import { LiftDetail, SessionsDetail, VolumeDetail } from "../details/TrainingDetails";
import { MUSCLES, fmtDay, fmtNum } from "../format";
import { Icon } from "../components/Icons";

type Open = null | "paste" | "volume" | "sessions" | "program" | "fatigue" | KeyLift;

function trendLabel(l: KeyLift, recordDates: Set<string>) {
  const s = l.sessions;
  if (s.length && recordDates.has(`${l.exercise}|${s[s.length - 1].date}`)) return <span className="chip accent"><Icon name="trophy" /> Record</span>;
  const g = gain(l);
  if (l.stalled) return <span className="chip">Stable</span>;
  if (g != null && g > 0) return <span className="chip good">↑ +{fmtNum(g, 1)} kg</span>;
  return null;
}

/** Rep gauge: one segment per rep of the progression range, filled up to the last session. */
function RepGauge({ l }: { l: KeyLift }) {
  const [lo, hi] = l.range;
  const last = l.sessions[l.sessions.length - 1]?.best_set.reps ?? 0;
  const target = l.next?.kind === "reps" ? l.next.reps : null;
  const reps = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <div className="gauge" role="img" aria-label={`${last} répétitions sur une fourchette de ${lo} à ${hi}`}>
      <div className="gauge-bar">
        {reps.map((r) => <span key={r} className={`${r <= last ? "on" : ""} ${r === target ? "target" : ""}`} />)}
      </div>
      <div className="gauge-scale"><span>{lo}</span><span>{hi} reps</span></div>
    </div>
  );
}

function gain(l: KeyLift): number | null {
  const s = l.sessions;
  return s.length > 1 ? s[s.length - 1].e1rm - s[0].e1rm : null;
}

export function Training() {
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const workouts = useQuery({ queryKey: ["workouts"], queryFn: () => api.workouts(40) });
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const d = dash.data;

  if (dash.isError && !d) return <LoadError error={dash.error} onRetry={() => dash.refetch()} />;
  if (!d) return <div className="tiles"><div className="skeleton wide" /><div className="skeleton" /><div className="skeleton" /></div>;

  const total = MUSCLES.reduce((s, x) => s + (d.volume_week[x.key] ?? 0), 0);
  const hist = d.volume_history.map((w) => MUSCLES.reduce((s, x) => s + (w[x.key] ?? 0), 0));
  const histMax = Math.max(1, ...hist);
  const muscleMax = Math.max(1, ...MUSCLES.map((x) => d.volume_week[x.key] ?? 0));
  const recent = workouts.data?.slice(0, 3) ?? [];
  const recordDates = new Set(d.records.map((r) => `${r.exercise}|${r.date}`));

  return (
    <>
      <header className="head">
        <div>
          <div className="eyebrow">Haut du corps</div>
          <h1>Entraînement</h1>
        </div>
        <button className="btn small head-paste" onClick={() => setOpen("paste")} aria-label="Importer une séance">Importer<span className="wide-only"> une séance</span></button>
      </header>

      <div className="tiles">
        <Tile label="Séries cette semaine" dark className="wide" onOpen={() => setOpen("volume")}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
            <div className="num xl"><CountUp value={total} format={(v) => fmtNum(v, total % 1 ? 1 : 0)} /><small>séries</small></div>
            <div className="mini-bars" style={{ width: 120 }} aria-hidden>
              {hist.map((v, i) => (
                <span key={i} className={i === hist.length - 1 ? "on" : ""} style={{ height: `${(v / histMax) * 100}%`, ["--d" as string]: `${i * 50}ms` }} />
              ))}
            </div>
          </div>
          <div className="muscle-bars">
            {MUSCLES.map((x) => {
              const v = d.volume_week[x.key] ?? 0;
              return (
                <div key={x.key}>
                  <span className="mb-label">{x.label}</span>
                  <span className="mb-track"><span style={{ width: `${(v / muscleMax) * 100}%`, background: x.color }} /></span>
                  <b>{fmtNum(v, v % 1 ? 1 : 0)}</b>
                </div>
              );
            })}
          </div>
        </Tile>

        <Tile label="Fatigue musculaire" className="wide" onOpen={() => setOpen("fatigue")}>
          <BodyMap muscles={d.fatigue.muscles} />
          <ul className="fat-rows">
            {d.fatigue.muscles.map((m) => (
              <li key={m.muscle}>
                <span className="fl">{m.label}</span>
                <span className={`fat-t ${m.status}`}>{statusText(m)}</span>
                <span className="fat-track" aria-hidden><span className={`l-${m.status}`} style={{ width: `${Math.max(3, m.fatigue)}%` }} /></span>
              </li>
            ))}
          </ul>
          <div className="muted">Estimation d'après tes séries. Touche pour voir jour par jour.</div>
        </Tile>

        <Tile label="Dernières séances" className="wide" onOpen={() => setOpen("sessions")}>
          {recent.length === 0 && <div className="muted">Importe Liftosaur dans Réglages.</div>}
          <ul className="recent">
            {recent.map((w) => (
              <li key={w.id}>
                <span className="r-day">{fmtDay(w.date, { weekday: "short", day: "numeric" })}</span>
                <span className="r-label ellipsis">
                  {w.source === "compensation" ? <><Icon name="bolt" /> {w.label}</> : w.source === "rescue" ? <><Icon name="moon" /> {w.label}</> : w.label || w.exercises.map((e) => e.name).join(" · ")}
                </span>
                <span className="r-sets">{w.exercises.reduce((n, e) => n + e.sets, 0)} séries</span>
              </li>
            ))}
          </ul>
          <div className="muted">{workouts.data?.length ?? 0} séance{(workouts.data?.length ?? 0) > 1 ? "s" : ""} · toucher pour les voir ou en retirer</div>
        </Tile>

        {d.key_lifts.map((l) => {
          const s = l.sessions[l.sessions.length - 1];
          return (
            <Tile key={l.exercise} label={l.label} onOpen={() => setOpen(l)}>
              <div className="num s">
                {s ? (s.best_set.weight_kg ? fmtNum(s.best_set.weight_kg, s.best_set.weight_kg % 1 ? 1 : 0) : "PDC") : "—"}
                {s?.best_set.weight_kg ? <small>kg</small> : null}
                {s ? <small> × {s.best_set.reps}</small> : null}
              </div>
              {s ? <RepGauge l={l} /> : <div className="muted">pas encore</div>}
              {l.next && <div className="target-line">→ {l.next.text}</div>}
              <span className="spacer" />
              {l.sessions.length > 1 ? <Spark data={l.sessions} k="e1rm" height={30} /> : <div style={{ height: 30 }} />}
              {trendLabel(l, recordDates)}
            </Tile>
          );
        })}

        <Tile label="Programme" className="wide compact" onOpen={() => setOpen("program")}>
          <div className="num s" style={{ fontSize: 22 }}>A · B · C + renfo</div>
          {d.program_update?.pending ? (
            <div className="prog-due"><span className="dot" aria-hidden />Nouvelles cibles · {d.program_update.count} exercice{d.program_update.count > 1 ? "s" : ""} à recopier dans Liftosaur</div>
          ) : (
            <div className="muted">À jour dans Liftosaur · {d.today_plan.next_day} ensuite</div>
          )}
        </Tile>
      </div>

      {open === "volume" && <VolumeDetail d={d} onClose={close} />}
      {open === "fatigue" && <FatigueDetail d={d} onClose={close} />}
      {open === "paste" && (
        <Sheet title="Importer une séance" onClose={close}>
          <div className="section">
            <p className="prose muted" style={{ marginBottom: 10 }}>
              À la fin de la séance dans Liftosaur : <strong>Partager › Copy as Text</strong>, puis colle le texte ici.
            </p>
            <PasteWorkout />
          </div>
        </Sheet>
      )}
      {open === "sessions" && <SessionsDetail onClose={close} />}
      {open === "program" && <ProgramSheet onClose={close} />}
      {open && typeof open === "object" && <LiftDetail l={open} onClose={close} />}
    </>
  );
}
