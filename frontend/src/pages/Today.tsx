import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { CompensationSheet } from "../components/CompensationSheet";
import { RecommendationCard } from "../components/RecommendationCard";
import { Ring } from "../components/Ring";
import { VolumeBars } from "../components/VolumeBars";
import { WeightChart } from "../components/WeightChart";
import { fmtDay, fmtLongToday, fmtNum, fmtSigned, fmtSleep } from "../format";

export function Today() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [sheet, setSheet] = useState(false);

  if (q.isError) {
    return (
      <div className="card">
        <strong>Impossible de joindre l'app</strong>
        <p className="sub">{(q.error as Error).message}</p>
        <button className="btn" onClick={() => q.refetch()}>Réessayer</button>
      </div>
    );
  }
  const d = q.data;
  if (!d) return <div className="grid">{[160, 120, 80, 220].map((h, i) => <div key={i} className="skeleton" style={{ height: h }} />)}</div>;

  const c = d.consistency;
  const week = c.weeks[c.weeks.length - 1];
  const progStart = c.weeks[0]?.start;
  const totalDays = progStart ? (new Date(d.goal_date).getTime() - new Date(progStart).getTime()) / 864e5 : 1;
  const pct = Math.max(2, Math.min(100, 100 - (d.days_left / totalDays) * 100));
  const m = d.latest_metrics;

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">{fmtLongToday(d.today)}</div>
        <h1 className="large-title">Aujourd'hui</h1>
      </header>

      <div className="grid">
        <section className="card hero">
          <div className="row between" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="sub" style={{ fontWeight: 600 }}>Road to Feb 27</div>
              <div className="big-number">J−{d.days_left}</div>
              <div className="sub">avant le {fmtDay(d.goal_date, { day: "numeric", month: "long" }).replace(/^1 /, "1er ")}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="big-number" style={{ fontSize: 34 }}>{Math.ceil(d.days_left / 7)}</div>
              <div className="sub">semaines</div>
            </div>
          </div>
          <div className="hero-track" aria-hidden><div style={{ width: `${pct}%` }} /></div>
        </section>

        <section className="card">
          <div className="card-title"><span className="dot" style={{ background: "var(--green)" }} />Régularité</div>
          <div className="row" style={{ gap: 18 }}>
            <Ring value={week?.sessions ?? 0} max={2}>
              <div>
                <div style={{ fontFamily: "var(--round)", fontWeight: 700, fontSize: 24 }}>{week?.sessions ?? 0}</div>
                <div className="foot" style={{ fontSize: 11 }}>{(week?.sessions ?? 0) > 1 ? "séances" : "séance"}</div>
              </div>
            </Ring>
            <div className="stack" style={{ gap: 4 }}>
              <div><span className="big-number" style={{ fontSize: 32 }}>{c.held_count}</span><span className="unit">sur {c.total} semaines tenues</span></div>
              <div className="sub">{d.message_of_day}</div>
              <div className="foot">{c.active_days_month} jours actifs ce mois-ci</div>
            </div>
          </div>
          <div className="weeks" aria-label="Semaines depuis le début">
            {c.weeks.map((w) => (
              <span key={w.start} className={`${w.held ? "held" : ""} ${w.current ? "current" : ""}`} title={`Semaine du ${fmtDay(w.start)} : ${w.sessions} séance(s)`}>
                {w.held ? "✓" : ""}
              </span>
            ))}
          </div>
        </section>

        <button className="cta span-2" onClick={() => setSheet(true)}>
          <span className="icon" aria-hidden>⚡️</span>
          <span className="stack" style={{ gap: 2 }}>
            <span className="title">Séance compensation</span>
            <span className="sub">Pas de matériel ? 10 minutes de pompes et gainage suffisent.</span>
          </span>
          <span className="chevron" aria-hidden>›</span>
        </button>

        {d.stall_alert && (
          <section className="card span-2">
            <div className="banner">
              <span className="badge" style={{ background: "var(--orange)" }} aria-hidden>↗</span>
              <span className="sub" style={{ color: "var(--label)" }}>{d.stall_alert.message}</span>
            </div>
          </section>
        )}

        <section className="card">
          <div className="card-title">
            <span className="dot" style={{ background: "var(--blue)" }} />Poids · tendance
            <span className="spacer" />
            {d.weight.palier && <span className="chip">Palier {fmtNum(d.weight.palier.level_kg, 1)} kg · {d.weight.palier.days_held} j</span>}
          </div>
          <div>
            <span className="big-number">{fmtNum(d.weight.trend, 1)}</span><span className="unit">kg</span>
            <span className="chip blue" style={{ marginLeft: 10, verticalAlign: "middle" }}>{fmtSigned(d.weight.slope_kg_per_week)} kg/sem</span>
          </div>
          <WeightChart weight={d.weight} days={42} height={170} />
          <p className="foot" style={{ margin: "4px 0 0" }}>Trait bleu : moyenne sur 7 jours. Les points gris sont les pesées du jour — le bruit, pas le signal.</p>
        </section>

        <RecommendationCard rec={d.recommendation} />

        <section className="card">
          <div className="card-title">
            <span className="dot" style={{ background: "var(--pink)" }} />Volume de la semaine
            <span className="spacer" />
            <Link to="/entrainement" className="foot" style={{ color: "var(--blue)", textDecoration: "none" }}>Détails</Link>
          </div>
          <VolumeBars volume={d.volume_week} />
        </section>

        <section className="card">
          <div className="card-title"><span className="dot" style={{ background: "var(--teal)" }} />Récupération{m ? ` · ${fmtDay(m.date)}` : ""}</div>
          {m ? (
            <div className="row" style={{ justifyContent: "space-around", textAlign: "center" }}>
              <div><div className="big-number" style={{ fontSize: 26 }}>{fmtNum(m.steps)}</div><div className="foot">pas</div></div>
              <div><div className="big-number" style={{ fontSize: 26 }}>{fmtSleep(m.sleep_seconds)}</div><div className="foot">sommeil</div></div>
              <div><div className="big-number" style={{ fontSize: 26 }}>{fmtNum(m.body_battery_high)}</div><div className="foot">Body Battery</div></div>
            </div>
          ) : <p className="sub" style={{ margin: 0 }}>Connecte Garmin dans Réglages pour voir tes pas et ton sommeil.</p>}
          {d.garmin.state !== "ok" && (
            <p className="foot" style={{ margin: "12px 0 0" }}>
              Garmin : {d.garmin.state === "needs_login" ? "connexion à faire" : "synchro en pause"} — <Link to="/reglages" style={{ color: "var(--blue)" }}>voir Réglages</Link>
            </p>
          )}
        </section>
      </div>

      {sheet && <CompensationSheet onClose={() => setSheet(false)} />}
    </>
  );
}
