import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import type { KeyLift } from "../api";
import { CountUp } from "../components/CountUp";
import { Spark } from "../components/Spark";
import { LoadError } from "../components/LoadError";
import { Tile } from "../components/Tile";
import { ProgramSheet } from "../details/Guides";
import { LiftDetail, SessionsDetail, VolumeDetail } from "../details/TrainingDetails";
import { MUSCLES, fmtDay, fmtNum } from "../format";
import { Icon } from "../components/Icons";

type Open = null | "volume" | "sessions" | "program" | KeyLift;

function trendLabel(l: KeyLift, recordDates: Set<string>) {
  const s = l.sessions;
  if (s.length && recordDates.has(`${l.exercise}|${s[s.length - 1].date}`)) return <span className="chip accent"><Icon name="trophy" /> Record</span>;
  if (l.stalled) return <span className="chip accent">Plateau</span>;
  if (s.length > 1 && s[s.length - 1].e1rm > s[0].e1rm) return <span className="chip good">↑ en progrès</span>;
  return null;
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
  const last = workouts.data?.[0];
  const recordDates = new Set(d.records.map((r) => `${r.exercise}|${r.date}`));

  return (
    <>
      <header className="head">
        <div>
          <div className="eyebrow">Haut du corps</div>
          <h1>Entraînement</h1>
        </div>
      </header>

      <div className="tiles">
        <Tile label="Volume de la semaine" dark className="wide" onOpen={() => setOpen("volume")}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
            <div className="num xl"><CountUp value={total} format={(v) => fmtNum(v, total % 1 ? 1 : 0)} /><small>séries</small></div>
            <div className="mini-bars" style={{ width: 120 }} aria-hidden>
              {hist.map((v, i) => (
                <span key={i} className={i === hist.length - 1 ? "on" : ""} style={{ height: `${(v / histMax) * 100}%`, ["--d" as string]: `${i * 50}ms` }} />
              ))}
            </div>
          </div>
          <span className="spacer" />
          <div className="stackbar" aria-hidden>
            {MUSCLES.map((x) => (d.volume_week[x.key] ?? 0) > 0 && (
              <span key={x.key} style={{ flex: d.volume_week[x.key], background: x.color }} />
            ))}
            {total === 0 && <span style={{ flex: 1, background: "var(--hero-2)" }} />}
          </div>
          <div className="legend">
            {MUSCLES.map((x) => (
              <span key={x.key}><i style={{ background: x.color }} />{x.label} {fmtNum(d.volume_week[x.key], d.volume_week[x.key] % 1 ? 1 : 0)}</span>
            ))}
          </div>
        </Tile>

        {d.key_lifts.map((l) => {
          const s = l.sessions[l.sessions.length - 1];
          return (
            <Tile key={l.exercise} label={l.label} onOpen={() => setOpen(l)}>
              <div className="num s">
                {s ? (s.best_set.weight_kg ? fmtNum(s.best_set.weight_kg, s.best_set.weight_kg % 1 ? 1 : 0) : "PDC") : "—"}
                {s?.best_set.weight_kg ? <small>kg</small> : null}
              </div>
              <div className="muted">{s ? `× ${s.best_set.reps} reps` : "pas encore"}</div>
              {l.next && <div className="target-line">→ {l.next.text}</div>}
              <span className="spacer" />
              {l.sessions.length > 1 ? <Spark data={l.sessions} k="e1rm" height={36} /> : <div style={{ height: 36 }} />}
              {trendLabel(l, recordDates)}
            </Tile>
          );
        })}

        <Tile label="Programme" className="wide compact" onOpen={() => setOpen("program")}>
          <div className="num s" style={{ fontSize: 22 }}>A · B · C + renfo</div>
          <div className="muted">À copier dans Liftosaur · {d.today_plan.next_day} ensuite</div>
        </Tile>

        <Tile label="Séances" className="wide compact" onOpen={() => setOpen("sessions")}>
          <div className="num s">{workouts.data?.length ?? "—"}<small>au total</small></div>
          <div className="muted ellipsis">
            {last ? `Dernière : ${fmtDay(last.date, { weekday: "long", day: "numeric" })}${last.source === "compensation" ? " · express" : last.source === "rescue" ? " · jour sans" : ""}` : "Importe Liftosaur dans Réglages."}
          </div>
        </Tile>
      </div>

      {open === "volume" && <VolumeDetail d={d} onClose={close} />}
      {open === "sessions" && <SessionsDetail onClose={close} />}
      {open === "program" && <ProgramSheet onClose={close} />}
      {open && typeof open === "object" && <LiftDetail l={open} onClose={close} />}
    </>
  );
}
