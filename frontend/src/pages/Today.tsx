import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, isQueued, QUEUED_TEXT } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { RescueSheet } from "../components/RescueSheet";
import { SetupChecklist } from "../components/SetupChecklist";
import { GoalsSheet } from "../details/GoalsSheet";
import { Celebration, MilestonesDetail, MilestonesTile, ReviewDetail } from "../details/Motivation";
import { CountUp } from "../components/CountUp";
import { Spark } from "../components/Spark";
import { LoadError } from "../components/LoadError";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { CaloriesDetail, CountdownDetail, NextSessionDetail, RecoveryDetail, WeekDetail, WeightDetail } from "../details/TodayDetails";
import { fmtLongToday, fmtNum, fmtSigned, fmtSleep } from "../format";
import { Icon } from "../components/Icons";

type Open = null | "countdown" | "week" | "weight" | "calories" | "recovery" | "express" | "rescue" | "next" | "goals" | "review" | "milestones";
const ACTIONABLE = ["increase", "decrease", "consolidate"];

export function Today() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [open, setOpen] = useState<Open>(null);
  const sync = useMutation({
    mutationFn: api.garminSync,
    onSuccess: (s) => {
      qc.invalidateQueries();
      toast({ text: s.state === "ok" ? "Garmin à jour ✓" : "Garmin à connecter (Réglages)" });
    },
  });
  const close = () => setOpen(null);
  const renfo = useMutation({
    mutationFn: () => api.logCompensation({ preset_id: "renfo20" }),
    onSuccess: (w) => {
      qc.invalidateQueries();
      toast(isQueued(w)
        ? { text: `Renfo ${QUEUED_TEXT}` }
        : { text: "Renfo enregistré", action: { label: "Annuler", run: () => api.deleteWorkout(w.id).then(() => qc.invalidateQueries()) } });
    },
  });

  if (q.isError && !q.data) return <LoadError error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  if (!d) return <div className="tiles"><div className="skeleton wide" style={{ minHeight: 300 }} /><div className="skeleton" /><div className="skeleton" /></div>;

  const weeks = d.consistency;
  const sessions = weeks.weeks[weeks.weeks.length - 1]?.sessions ?? 0;
  const start = weeks.weeks[0]?.start;
  const span = start ? (Date.parse(d.goal_date) - Date.parse(start)) / 864e5 : 1;
  const elapsed = Math.max(0.02, 1 - d.days_left / span);
  const n = d.nutrition;
  const action = ACTIONABLE.includes(d.recommendation.kind);
  const todayK = n.today.kcal;
  const kcalPct = n.kcal_target && todayK ? Math.min(100, (todayK / n.kcal_target) * 100) : 0;
  const plan = d.today_plan;
  const kcalLine = action
    ? `${d.recommendation.delta_kcal > 0 ? "+" : "−"}${Math.abs(d.recommendation.delta_kcal)} conseillé`
    : todayK == null ? `pas encore reçu · moy. 7 j : ${fmtNum(n.avg_kcal_7d)}`
    : n.today.gap != null && n.today.gap > 0 ? `il manque ${fmtNum(n.today.gap)}` : "objectif atteint ✓";
  const m = d.latest_metrics;

  return (
    <>
      <header className="head">
        <div>
          <div className="eyebrow">{fmtLongToday(d.today)}</div>
          <h1>Bonjour</h1>
        </div>
        <div className="head-actions">
          <button className="btn primary head-express" onClick={() => setOpen("express")}>
            <Icon name="bolt" /> Séance express
          </button>
          <button className="round" onClick={() => sync.mutate()} aria-label="Synchroniser Garmin" disabled={sync.isPending}>
          <span className={sync.isPending ? "spin" : ""} style={{ display: "inline-block" }}>↻</span>
          </button>
        </div>
      </header>

      <div className="tiles">
        <Tile label="Road to Feb 27" className="wide band" onOpen={() => setOpen("countdown")}>
          <div className="band-row">
            <div className="num xl"><CountUp value={d.days_left} format={(v) => fmtNum(v)} /></div>
            <div>
              <div className="band-t">jours restants</div>
              <div className="muted">{Math.ceil(d.days_left / 7)} semaines · {Math.round(elapsed * 100)} % du chemin</div>
            </div>
          </div>
          <div className="meter"><span style={{ width: `${elapsed * 100}%` }} /></div>
        </Tile>

        <section className={`tile wide today hero ${plan.kind}`}>
          <div className="top">
            <span className="label">Aujourd'hui</span>
            <span className="chip">{plan.kind === "renfo" ? <><Icon name="moon" /> soir léger</> : plan.kind === "done" ? "✓ fait" : <><Icon name="dumbbell" /> séance</>}</span>
          </div>
          <strong className="plan-title">{plan.kind === "seance" ? `Ce soir : ${plan.next_day}` : plan.title}</strong>
          {plan.kind === "seance" && (() => {
            const fresh = d.fatigue.muscles.filter((x) => x.status === "ready").map((x) => x.label);
            const spared = d.fatigue.muscles.filter((x) => x.status !== "ready").map((x) => x.label);
            return fresh.length || spared.length ? (
              <div className="muted">
                {fresh.length > 0 && <>Prêts : {fresh.join(", ")}</>}
                {fresh.length > 0 && spared.length > 0 && " · "}
                {spared.length > 0 && <>Encore sollicités : {spared.join(", ")}</>}
              </div>
            ) : null;
          })()}
          <div className="plan-actions">
            {plan.kind === "renfo" && (
              <button className="btn primary" onClick={() => renfo.mutate()} disabled={renfo.isPending}>Renfo 20 min fait</button>
            )}
            <button className={`btn ${plan.kind === "seance" ? "primary" : ""}`} onClick={() => setOpen("next")}>Voir la séance</button>
            <button className="btn express-inline" onClick={() => setOpen("express")}><Icon name="bolt" /> Express</button>
            {plan.kind !== "done" && <button className="btn ghost" onClick={() => setOpen("rescue")}>Jour sans</button>}
          </div>
        </section>

        <Celebration d={d} onReview={() => setOpen("review")} />

        <section className="tile wide full stats" aria-label="Repères">
          <button className="stat" onClick={() => setOpen("week")}>
            <span className="label">Semaine</span>
            <span className="num s">{Math.min(sessions, 9)}<small>/ 2</small></span>
            <span className="muted">séances · {weeks.active_days_total} jours actifs</span>
            <span className="seg2" aria-hidden>
              <span className={sessions >= 1 ? "on" : ""} />
              <span className={sessions >= 2 ? "on" : ""} />
            </span>
            <span className="sr-only"> · voir le détail</span>
          </button>
          <button className="stat" onClick={() => setOpen("weight")}>
            <span className="label">Poids</span>
            <span className="num s"><CountUp value={d.weight.trend} format={(v) => fmtNum(v, 1)} /><small>kg</small></span>
            <span className="muted">{fmtSigned(d.weight.slope_kg_per_week)} / sem</span>
            <Spark data={d.weight.points.slice(-28)} k="trend" height={40} />
            <span className="sr-only"> · voir le détail</span>
          </button>
          <button className="stat" onClick={() => setOpen("calories")}>
            <span className="label">Calories{action && <span className="badge-dot" aria-label="Action conseillée" />}</span>
            {todayK != null ? (
              <span className="num s"><CountUp value={todayK} format={(v) => fmtNum(v)} />{n.kcal_target ? <small>/ {fmtNum(n.kcal_target)}</small> : null}</span>
            ) : (
              <span className="num s">–&nbsp;<small>aujourd'hui</small></span>
            )}
            <span className="muted">{kcalLine}</span>
            {todayK != null && <span className="meter"><span style={{ width: `${kcalPct}%` }} /></span>}
            <span className="sr-only"> · voir le détail</span>
          </button>
          <button className="stat" onClick={() => setOpen("recovery")}>
            <span className="label">Récup</span>
            <span className="num s">{fmtSleep(m?.sleep_seconds)}</span>
            <span className="muted">sommeil</span>
            <span className="muted"><Icon name="bolt" /> {fmtNum(m?.body_battery_high)} · {fmtNum(m?.steps)} pas</span>
            <span className="sr-only"> · voir le détail</span>
          </button>
        </section>

        <MilestonesTile d={d} onOpen={() => setOpen("milestones")} />

        <SetupChecklist d={d} onGoals={() => setOpen("goals")} />
      </div>

      {open === "countdown" && <CountdownDetail d={d} onClose={close} />}
      {open === "week" && <WeekDetail d={d} onClose={close} />}
      {open === "weight" && <WeightDetail d={d} onClose={close} />}
      {open === "calories" && <CaloriesDetail d={d} onClose={close} />}
      {open === "recovery" && <RecoveryDetail d={d} onClose={close} />}
      {open === "express" && <CompensationSheet onClose={close} />}
      {open === "rescue" && <RescueSheet onClose={close} onExpress={() => setOpen("express")} />}
      {open === "next" && <NextSessionDetail d={d} onClose={close} />}
      {open === "goals" && <GoalsSheet onClose={close} />}
      {open === "review" && d.weekly_review && <ReviewDetail d={d} onClose={close} />}
      {open === "milestones" && <MilestonesDetail d={d} onClose={close} />}
    </>
  );
}
