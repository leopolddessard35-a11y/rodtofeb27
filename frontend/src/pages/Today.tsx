import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { CountUp } from "../components/CountUp";
import { Dial } from "../components/Dial";
import { Spark } from "../components/Spark";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { CaloriesDetail, CountdownDetail, RecoveryDetail, WeekDetail, WeightDetail } from "../details/TodayDetails";
import { fmtLongToday, fmtNum, fmtSigned, fmtSleep } from "../format";

type Open = null | "countdown" | "week" | "weight" | "calories" | "recovery" | "express";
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
  const kcalPct = n.avg_kcal_7d && n.kcal_target ? Math.min(100, (n.avg_kcal_7d / n.kcal_target) * 100) : 0;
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

        <Tile label="Semaine" onOpen={() => setOpen("week")}>
          <div className="num">{Math.min(sessions, 9)}<small>/ 2</small></div>
          <div className="muted">séances</div>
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
          <div className="num s"><CountUp value={n.avg_kcal_7d} format={(v) => fmtNum(v)} /></div>
          <div className="muted">{action ? `${d.recommendation.delta_kcal > 0 ? "+" : "−"}${Math.abs(d.recommendation.delta_kcal)} conseillé` : "moy. 7 jours"}</div>
          <span className="spacer" />
          <div className="meter"><span style={{ width: `${kcalPct}%` }} /></div>
        </Tile>

        <Tile label="Récup" onOpen={() => setOpen("recovery")}>
          <div className="num s">{fmtSleep(m?.sleep_seconds)}</div>
          <div className="muted">sommeil</div>
          <span className="spacer" />
          <div className="muted">⚡ {fmtNum(m?.body_battery_high)} · {fmtNum(m?.steps)} pas</div>
        </Tile>
      </div>

      {open === "countdown" && <CountdownDetail d={d} onClose={close} />}
      {open === "week" && <WeekDetail d={d} onClose={close} />}
      {open === "weight" && <WeightDetail d={d} onClose={close} />}
      {open === "calories" && <CaloriesDetail d={d} onClose={close} />}
      {open === "recovery" && <RecoveryDetail d={d} onClose={close} />}
      {open === "express" && <CompensationSheet onClose={close} />}
    </>
  );
}
