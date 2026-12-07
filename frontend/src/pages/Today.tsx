import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { RescueSheet } from "../components/RescueSheet";
import { SetupChecklist } from "../components/SetupChecklist";
import { GoalsSheet } from "../details/GoalsSheet";
import { Celebration, MilestonesDetail, MilestonesTile, ReviewDetail, SourcesAlert, SourcesDetail } from "../details/Motivation";
import { CountUp } from "../components/CountUp";
import { Dial } from "../components/Dial";
import { Spark } from "../components/Spark";
import { LoadError } from "../components/LoadError";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { CaloriesDetail, CountdownDetail, NextSessionDetail, RecoveryDetail, WeekDetail, WeightDetail } from "../details/TodayDetails";
import { fmtLongToday, fmtNum, fmtSigned, fmtSleep } from "../format";
import { Icon } from "../components/Icons";

type Open = null | "countdown" | "week" | "weight" | "calories" | "recovery" | "express" | "rescue" | "next" | "goals" | "sources" | "review" | "milestones";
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
      toast({ text: "Renfo enregistré", action: { label: "Annuler", run: () => api.deleteWorkout(w.id).then(() => qc.invalidateQueries()) } });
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
  const nextLifts = d.key_lifts.filter((l) => l.next);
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
        <SourcesAlert d={d} onOpen={() => setOpen("sources")} />

        <section className={`tile wide today ${plan.kind}`}>
          <div className="top">
            <span className="label">Aujourd'hui</span>
            <span className="chip">{plan.kind === "renfo" ? <><Icon name="moon" /> soir léger</> : plan.kind === "done" ? "✓ fait" : <><Icon name="dumbbell" /> séance</>}</span>
          </div>
          <strong className="plan-title">{plan.kind === "seance" ? `Ce soir : ${plan.next_day}` : plan.title}</strong>
          <div className="muted">{plan.kind === "seance" ? plan.text : `${plan.text} Prochaine séance : ${plan.next_day}.`}</div>
          {plan.kind !== "renfo" && nextLifts.length > 0 && (
            <div className="targets" aria-label={plan.kind === "done" ? "Cibles de la prochaine séance" : "Cibles de la séance"}>
              {nextLifts.map((l) => (
                <span key={l.exercise}><span className="muted">{l.label}</span><b>{l.next!.text}</b></span>
              ))}
            </div>
          )}
          {plan.kind === "seance" && nextLifts.length === 0 && (
            <div className="muted">Les cibles par exercice apparaîtront après ta première séance Liftosaur.</div>
          )}
          {d.refuel.status === "gap" && <div className="refuel"><Icon name="fork" /> {d.refuel.message}</div>}
          <div className="plan-actions">
            {plan.kind === "renfo" && (
              <button className="btn primary" onClick={() => renfo.mutate()} disabled={renfo.isPending}>Renfo 20 min fait</button>
            )}
            <button className={`btn ${plan.kind === "seance" ? "primary" : ""}`} onClick={() => setOpen("next")}>Voir la séance</button>
            <button className="btn express-inline" onClick={() => setOpen("express")}><Icon name="bolt" /> Express</button>
            {plan.kind !== "done" && <button className="btn ghost" onClick={() => setOpen("rescue")}>Jour sans</button>}
          </div>
        </section>

        <SetupChecklist d={d} onGoals={() => setOpen("goals")} />

        <Tile label="Road to Feb 27" dark className="wide tall countdown" onOpen={() => setOpen("countdown")}>
          <div className="countdown-body">
            <Dial value={elapsed} size={230} onDark>
              <div>
                <div className="muted">jours restants</div>
                <div className="num xl"><CountUp value={d.days_left} format={(v) => fmtNum(v)} /></div>
                <div className="muted">{Math.ceil(d.days_left / 7)} semaines</div>
              </div>
            </Dial>
          </div>
        </Tile>

        <Celebration d={d} onReview={() => setOpen("review")} />

        <Tile label="Semaine" onOpen={() => setOpen("week")}>
          <div className="num">{Math.min(sessions, 9)}<small>/ 2</small></div>
          <div className="muted">séances · {weeks.active_days_total} jours actifs</div>
          <span className="spacer" />
          <div className="toggles" aria-hidden>
            <span className={`toggle ${sessions >= 1 ? "on" : ""}`} />
            <span className={`toggle ${sessions >= 2 ? "on" : ""}`} />
          </div>
        </Tile>

        <Tile label="Poids" onOpen={() => setOpen("weight")}>
          <div className="num s"><CountUp value={d.weight.trend} format={(v) => fmtNum(v, 1)} /><small>kg</small></div>
          <div className="muted">{fmtSigned(d.weight.slope_kg_per_week)} / sem</div>
          <span className="spacer" />
          <Spark data={d.weight.points.slice(-28)} k="trend" height={44} />
        </Tile>

        <Tile label="Calories" onOpen={() => setOpen("calories")} badge={action ? <span className="badge-dot" aria-label="Action conseillée" /> : undefined}>
          {todayK != null ? (
            <div className="num s"><CountUp value={todayK} format={(v) => fmtNum(v)} />{n.kcal_target ? <small>/ {fmtNum(n.kcal_target)}</small> : null}</div>
          ) : (
            <div className="num s">–&nbsp;<small>aujourd'hui</small></div>
          )}
          <div className="muted">{kcalLine}</div>
          <span className="spacer" />
          {todayK != null && <div className="meter"><span style={{ width: `${kcalPct}%` }} /></div>}
        </Tile>

        <Tile label="Récup" onOpen={() => setOpen("recovery")}>
          <div className="num s">{fmtSleep(m?.sleep_seconds)}</div>
          <div className="muted">sommeil</div>
          <span className="spacer" />
          <div className="muted"><Icon name="bolt" /> {fmtNum(m?.body_battery_high)} · {fmtNum(m?.steps)} pas</div>
        </Tile>

        <MilestonesTile d={d} onOpen={() => setOpen("milestones")} />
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
      {open === "sources" && <SourcesDetail d={d} onClose={close} />}
      {open === "review" && d.weekly_review && <ReviewDetail d={d} onClose={close} />}
      {open === "milestones" && <MilestonesDetail d={d} onClose={close} />}
    </>
  );
}
