import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { RescueSheet } from "../components/RescueSheet";
import { SetupChecklist } from "../components/SetupChecklist";
import { GoalsSheet } from "../details/GoalsSheet";
import { MilestonesDetail, MilestonesTile, RecordCard, ReviewDetail, ReviewTile, SourcesAlert, SourcesDetail } from "../details/Motivation";
import { CountUp } from "../components/CountUp";
import { Dial } from "../components/Dial";
import { Spark } from "../components/Spark";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { CaloriesDetail, CountdownDetail, NextSessionDetail, RecoveryDetail, WeekDetail, WeightDetail } from "../details/TodayDetails";
import { fmtLongToday, fmtNum, fmtSigned, fmtSleep } from "../format";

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
      toast({ text: "Renfo enregistré 🌙", action: { label: "Annuler", run: () => api.deleteWorkout(w.id).then(() => qc.invalidateQueries()) } });
    },
  });

  if (q.isError) {
    return (
      <div className="tile" style={{ minHeight: 0 }}>
        <strong>App injoignable</strong>
        <span className="muted">Vérifie que le Mac est allumé et sur le même Wi-Fi.</span>
        <button className="btn dark" onClick={() => q.refetch()}>Réessayer</button>
      </div>
    );
  }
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
  const kcalPct = n.kcal_target ? Math.min(100, ((todayK ?? n.avg_kcal_7d ?? 0) / n.kcal_target) * 100) : 0;
  const plan = d.today_plan;
  const nextLifts = d.key_lifts.filter((l) => l.next);
  const kcalLine = action
    ? `${d.recommendation.delta_kcal > 0 ? "+" : "−"}${Math.abs(d.recommendation.delta_kcal)} conseillé`
    : todayK == null ? `pas encore noté · moy. ${fmtNum(n.avg_kcal_7d)}`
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
            <span aria-hidden>⚡</span> Séance express
          </button>
          <button className="round" onClick={() => sync.mutate()} aria-label="Synchroniser Garmin" disabled={sync.isPending}>
          <span className={sync.isPending ? "spin" : ""} style={{ display: "inline-block" }}>↻</span>
          </button>
        </div>
      </header>

      <div className="tiles">
        <SetupChecklist d={d} onGoals={() => setOpen("goals")} />
        <SourcesAlert d={d} onOpen={() => setOpen("sources")} />
        {d.new_record && <RecordCard r={d.new_record} />}
        <ReviewTile d={d} onOpen={() => setOpen("review")} />
        <Tile label="Road to Feb 27" dark className="wide tall" onOpen={() => setOpen("countdown")}>
          <Dial value={elapsed} size={230} onDark>
            <div>
              <div className="muted">jours restants</div>
              <div className="num xl"><CountUp value={d.days_left} format={(v) => fmtNum(v)} /></div>
              <div className="muted">{Math.ceil(d.days_left / 7)} semaines</div>
            </div>
          </Dial>
        </Tile>

        <button className="pill wide" onClick={() => setOpen("express")}>
          <span className="dot" aria-hidden>⚡</span>
          <span>
            <div className="t">Séance express</div>
            <div className="s">Pas de matériel · 10 min</div>
          </span>
          <span className="chev" aria-hidden>›</span>
        </button>

        {plan && (
          <section className={`tile wide plan ${plan.kind}`}>
            <div className="top">
              <span className="label">Aujourd'hui</span>
              <span className="chip">{plan.kind === "renfo" ? "🌙 soir léger" : plan.kind === "done" ? "✓ fait" : "💪 séance"}</span>
            </div>
            <strong className="plan-title">{plan.title}</strong>
            <div className="muted">{plan.text}</div>
            {d.refuel.status === "gap" && <div className="refuel">🍽️ {d.refuel.message}</div>}
            {plan.kind !== "done" && (
              <div className="plan-actions">
                {plan.kind === "renfo" && (
                  <button className="btn primary small" onClick={() => renfo.mutate()} disabled={renfo.isPending}>Renfo 20 min fait</button>
                )}
                <button className="btn small" onClick={() => setOpen("rescue")}>Jour sans</button>
              </div>
            )}
          </section>
        )}

        <Tile label="Prochaine séance" className="wide next" onOpen={() => setOpen("next")}>
          <strong className="plan-title">{plan?.next_day ?? "Haut A · Poussée"}</strong>
          {nextLifts.length ? (
            <div className="targets">
              {nextLifts.map((l) => (
                <span key={l.exercise}><span className="muted">{l.label}</span><b>{l.next!.text}</b></span>
              ))}
            </div>
          ) : (
            <div className="muted">Les objectifs par exercice apparaîtront après ta première séance Liftosaur.</div>
          )}
        </Tile>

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
          <div className="num s"><CountUp value={todayK ?? n.avg_kcal_7d} format={(v) => fmtNum(v)} />{todayK != null && n.kcal_target ? <small>/ {fmtNum(n.kcal_target)}</small> : null}</div>
          <div className="muted">{todayK != null ? "aujourd'hui · " : ""}{kcalLine}</div>
          <span className="spacer" />
          <div className="meter"><span style={{ width: `${kcalPct}%` }} /></div>
        </Tile>

        <Tile label="Récup" onOpen={() => setOpen("recovery")}>
          <div className="num s">{fmtSleep(m?.sleep_seconds)}</div>
          <div className="muted">sommeil</div>
          <span className="spacer" />
          <div className="muted">⚡ {fmtNum(m?.body_battery_high)} · {fmtNum(m?.steps)} pas</div>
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
