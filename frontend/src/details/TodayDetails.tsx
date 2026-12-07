import { WeighInForm, WeighInList } from "../components/WeighIn";
import { chartAnim } from "../motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Area, Bar, BarChart, Cell, ComposedChart, Line, ReferenceDot, ReferenceLine, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "../api";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { fmtDay, fmtNum, fmtSigned, fmtSleep } from "../format";
import { ChartBox, tooltipStyle } from "./charts";
import { Icon } from "../components/Icons";

type P = { d: Dashboard; onClose: () => void };
const axis = { tickLine: false, axisLine: false, tick: { fontSize: 11 } } as const;

export function CountdownDetail({ d, onClose }: P) {
  const c = d.consistency;
  return (
    <Sheet title="Road to Feb 27" onClose={onClose}>
      <div className="section">
        <div className="num xl">J−{d.days_left}</div>
        <div className="muted" style={{ marginTop: 6 }}>
          Départ le {fmtDay(d.goal_date, { weekday: "long", day: "numeric", month: "long" }).replace(/ 1 /, " 1er ")}
        </div>
      </div>
      <div className="section rows">
        <div><span className="grow">Semaines restantes</span><span className="v">{Math.ceil(d.days_left / 7)}</span></div>
        <div><span className="grow">Semaines tenues</span><span className="v">{c.held_count} / {c.total}</span></div>
        <div><span className="grow">Jours actifs ce mois-ci</span><span className="v">{c.active_days_month}</span></div>
        {d.weight.palier && <div><span className="grow">Palier tenu</span><span className="v">{fmtNum(d.weight.palier.level_kg, 1)} kg</span></div>}
      </div>
      <div className="section">
        <h3>Le plan</h3>
        <p className="prose">Deux séances par semaine suffisent à tenir le cap, même deux Express de 10 minutes en déplacement.</p>
        <p className="prose muted">L'objectif d'ici février : monter doucement (+0,25 à +0,4 kg par semaine) et surtout garder chaque palier atteint.</p>
      </div>
    </Sheet>
  );
}

export function WeekDetail({ d, onClose }: P) {
  const weeks = d.consistency.weeks;
  const current = weeks[weeks.length - 1];
  return (
    <Sheet title="Régularité" onClose={onClose}>
      <div className="section">
        <div className="num">{current?.sessions ?? 0}<small>séance(s) cette semaine</small></div>
        <p className="prose muted" style={{ marginTop: 8 }}>{d.message_of_day}</p>
      </div>
      <div className="section">
        <h3>Séances par semaine</h3>
        <ChartBox height={170}>
          <BarChart data={weeks}>
            <XAxis dataKey="start" tickFormatter={(v) => fmtDay(v)} {...axis} />
            <YAxis width={28} allowDecimals={false} {...axis} />
            <ReferenceLine y={2} stroke="var(--ink-3)" strokeDasharray="4 4" />
            <Tooltip {...tooltipStyle} labelFormatter={(v) => `Semaine du ${fmtDay(String(v))}`} formatter={(v: number) => [v, "séances"]} />
            <Bar dataKey="sessions" radius={[10, 10, 10, 10]} maxBarSize={28} {...chartAnim()}>
              {weeks.map((w) => <Cell key={w.start} fill={w.held ? "var(--good)" : "var(--ink-3)"} />)}
            </Bar>
          </BarChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>Comment ça compte</h3>
        <p className="prose">Une semaine est tenue dès 2 séances : maison, salle ou compensation. Pas de série qui « casse » : une semaine ratée n'efface rien.</p>
      </div>
    </Sheet>
  );
}

export function WeightDetail({ d, onClose }: P) {
  const w = d.weight;
  const lastPoint = [...w.points].reverse().find((p) => p.trend != null);
  return (
    <Sheet title="Poids" onClose={onClose}>
      <div className="section">
        <div className="row" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div className="num">{fmtNum(w.trend, 1)}<small>kg · tendance</small></div>
          {w.slope_kg_per_week != null && <span className="chip accent">{fmtSigned(w.slope_kg_per_week)} kg/sem</span>}
        </div>
      </div>
      <div className="section">
        <h3>Ajouter une pesée</h3>
        <WeighInForm />
      </div>
      <div className="section">
        <h3>10 dernières semaines</h3>
        <ChartBox height={210}>
          <ComposedChart data={w.points}>
            <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v)} minTickGap={40} {...axis} />
            <YAxis width={40} domain={["dataMin - 0.5", "dataMax + 0.5"]} tickFormatter={(v) => fmtNum(v, 1)} {...axis} />
            <Tooltip {...tooltipStyle} labelFormatter={(v) => fmtDay(String(v), { weekday: "short", day: "numeric", month: "short" })}
              formatter={(v: number, n) => [`${fmtNum(v, 1)} kg`, n === "trend" ? "Tendance" : "Pesée"]} />
            {w.palier && <ReferenceLine y={w.palier.level_kg} stroke="var(--good)" strokeDasharray="5 5" />}
            <Scatter dataKey="weight" fill="var(--ink-3)" {...chartAnim()}
              shape={(p: { cx?: number; cy?: number }) => (p.cx == null || p.cy == null ? <g /> : <circle cx={p.cx} cy={p.cy} r={2.5} fill="var(--ink-3)" />)} />
            <Area dataKey="trend" type="monotone" stroke="none" fill="var(--caramel-soft)" tooltipType="none" {...chartAnim()} />
            <Line dataKey="trend" type="monotone" stroke="var(--hero)" strokeWidth={3.5} strokeLinecap="round" dot={false} {...chartAnim()} />
            {lastPoint && <ReferenceDot x={lastPoint.date} y={lastPoint.trend} r={6} fill="var(--accent)" stroke="var(--tile)" strokeWidth={3} ifOverflow="extendDomain" />}
          </ComposedChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>Lire la courbe</h3>
        <p className="prose">Le trait brun est la moyenne sur 7 jours (le point orange, c'est aujourd'hui) : c'est elle qui compte. Les points gris sont les pesées du jour, qui varient de ±1 kg avec l'eau et le sel.</p>
        {w.palier && <p className="prose muted">Palier de {fmtNum(w.palier.level_kg, 1)} kg tenu depuis {w.palier.days_held} jours (ligne pointillée). Rester au-dessus, c'est déjà gagner.</p>}
      </div>
      <div className="section">
        <h3>Mes pesées</h3>
        <WeighInList />
        <p className="prose muted" style={{ marginTop: 10 }}>
          Si tu te pèses plusieurs fois dans la journée, c'est la première pesée qui compte pour la courbe : le matin à jeun de préférence, le soir on pèse souvent 0,5 à 1 kg de plus. Une pesée saisie ici passe avant celle de Garmin.
        </p>
      </div>
    </Sheet>
  );
}

export function CaloriesDetail({ d, onClose }: P) {
  const qc = useQueryClient();
  const toast = useToast();
  const days = useQuery({ queryKey: ["nutrition", 14], queryFn: () => api.nutrition(14) });
  const rec = d.recommendation;
  const n = d.nutrition;
  const decide = useMutation({
    mutationFn: (action: "apply" | "dismiss") => api.decide(rec.id!, action),
    onSuccess: (_r, action) => {
      qc.invalidateQueries();
      onClose();
      toast({ text: action === "apply" ? "Objectif mis à jour ✓" : "Objectif inchangé" });
    },
  });
  const data = [...(days.data?.days ?? [])].reverse();
  const next = rec.kcal_target != null ? rec.kcal_target + rec.delta_kcal : null;
  return (
    <Sheet title="Calories" onClose={onClose}>
      <div className="section">
        <div className="num">{fmtNum(n.avg_kcal_7d)}<small>kcal / jour (7 j)</small></div>
        <div className="muted" style={{ marginTop: 6 }}>Objectif {fmtNum(n.kcal_target)} kcal · {n.logged_days_7d}/7 jours loggés</div>
      </div>
      <div className="section">
        <h3>Aujourd'hui</h3>
        <div className="macros">
          <span><b>{fmtNum(n.today.kcal)}</b><small>kcal</small></span>
          <span><b>{fmtNum(n.today.protein_g)}</b><small>prot. g</small></span>
          <span><b>{fmtNum(n.today.carbs_g)}</b><small>gluc. g</small></span>
          <span><b>{fmtNum(n.today.fat_g)}</b><small>lip. g</small></span>
        </div>
        {d.refuel.status === "gap" || d.refuel.status === "ok" ? (
          <p className="prose" style={{ marginTop: 12, fontWeight: 600 }}>{d.refuel.message}</p>
        ) : n.today.gap != null && n.today.gap > 0 ? (
          <p className="prose muted" style={{ marginTop: 12 }}>Encore {fmtNum(n.today.gap)} kcal pour atteindre l'objectif.</p>
        ) : null}
        {d.refuel.status === "gap" && d.refuel.ideas.length > 0 && (
          <ul className="plain" style={{ marginTop: 8 }}>{d.refuel.ideas.map((i) => <li key={i}>{i}</li>)}</ul>
        )}
      </div>
      <div className="section">
        <h3>Conseil</h3>
        <p className="prose" style={{ fontWeight: 600 }}>{rec.message}</p>
        {rec.notes.map((t) => <p key={t} className="prose muted">{t}</p>)}
        {rec.tips.map((t) => <p key={t} className="prose muted"><Icon name="bulb" /> {t}</p>)}
        {rec.id != null && (
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button className="btn primary" disabled={decide.isPending} onClick={() => decide.mutate("apply")}>
              Fait dans Yazio{next ? ` · ${fmtNum(next)}` : ""}
            </button>
            <button className="btn ghost" disabled={decide.isPending} onClick={() => decide.mutate("dismiss")}>Plus tard</button>
          </div>
        )}
      </div>
      <div className="section">
        <h3>14 derniers jours</h3>
        <ChartBox height={170}>
          <BarChart data={data}>
            <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v, { day: "numeric" })} {...axis} />
            <YAxis width={40} {...axis} />
            {n.kcal_target && <ReferenceLine y={n.kcal_target} stroke="var(--ink-2)" strokeDasharray="4 4" />}
            <Tooltip {...tooltipStyle} labelFormatter={(v) => fmtDay(String(v), { weekday: "short", day: "numeric" })} formatter={(v: number) => [`${fmtNum(v)} kcal`, "Calories"]} />
            <Bar dataKey="kcal" fill="var(--caramel)" radius={[8, 8, 8, 8]} maxBarSize={18} {...chartAnim()} />
          </BarChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>Comment l'app décide</h3>
        <p className="prose muted">+150 kcal si le poids stagne depuis 3 semaines alors que tu atteins ton objectif, et seulement si tes pesées sont assez régulières pour en être sûr. −150 seulement si ça monte de plus de 0,4 kg/semaine. Jamais deux changements en moins de 3 semaines, et jamais au-delà de 3500 kcal.</p>
      </div>
    </Sheet>
  );
}

export function NextSessionDetail({ d, onClose }: P) {
  const program = useQuery({ queryKey: ["program"], queryFn: api.program, staleTime: Infinity });
  const name = d.today_plan.next_day;
  const day = program.data?.days.find((x) => x.name === name);
  return (
    <Sheet title="Prochaine séance" onClose={onClose}>
      <div className="section">
        <div className="num s">{name}</div>
        <p className="prose muted" style={{ marginTop: 8 }}>Rotation A → B → C, dans l'ordre, quel que soit le jour. Mercredi et jeudi soir : renfo léger seulement.</p>
      </div>
      <div className="section rows">
        {d.key_lifts.map((l) => (
          <div key={l.exercise}>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{l.label}</div>
              <div className="muted">fourchette {l.range[0]}–{l.range[1]} reps</div>
            </span>
            <span className="v" style={{ fontWeight: 600, color: "var(--accent)" }}>{l.next?.text ?? "—"}</span>
          </div>
        ))}
      </div>
      <div className="section">
        <h3>La règle (double progression)</h3>
        <p className="prose">Même charge, +1 rep par séance. Quand toutes les séries atteignent le haut de la fourchette, +2 kg et on repart du bas.</p>
        <p className="prose muted">Rater la cible n'est pas un échec : on refait la même la fois suivante.</p>
      </div>
      {day && (
        <div className="section">
          <h3>Au programme</h3>
          <ul className="exlist">{day.exercises.map((e, i) => (
            <li key={i}><span><span className="fr">{e.label}</span><span className="en">{e.name}</span></span><span className="sch">{e.scheme}</span></li>
          ))}</ul>
        </div>
      )}
    </Sheet>
  );
}

export function RecoveryDetail({ d, onClose }: P) {
  const m = d.recent_metrics.map((x) => ({ ...x, sleep_h: x.sleep_seconds ? x.sleep_seconds / 3600 : null }));
  const last = d.latest_metrics;
  const week = m.slice(-7).filter((x) => x.sleep_h);
  const avgH = week.length ? week.reduce((s, x) => s + (x.sleep_h as number), 0) / week.length : null;
  return (
    <Sheet title="Récupération" onClose={onClose}>
      <div className="section rows">
        <div><span className="grow">Sommeil</span><span className="v">{fmtSleep(last?.sleep_seconds)}</span></div>
        <div><span className="grow">Score de sommeil</span><span className="v">{fmtNum(last?.sleep_score)}</span></div>
        <div><span className="grow">Body Battery max</span><span className="v">{fmtNum(last?.body_battery_high)}</span></div>
        <div><span className="grow">Pas</span><span className="v">{fmtNum(last?.steps)}</span></div>
      </div>
      <div className="section">
        <h3>Sommeil · 14 jours</h3>
        {avgH != null && <div className="muted" style={{ marginTop: -4 }}>Moyenne des 7 derniers jours : {fmtSleep(avgH * 3600)}</div>}
        <ChartBox height={150}>
          <BarChart data={m}>
            <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v, { day: "numeric" })} {...axis} />
            <YAxis width={28} domain={[0, 10]} {...axis} />
            <ReferenceLine y={8} stroke="var(--ink-3)" strokeDasharray="4 4" />
            {avgH != null && <ReferenceLine y={avgH} stroke="var(--caramel)" strokeWidth={1.5} ifOverflow="extendDomain" />}
            <Tooltip {...tooltipStyle} formatter={(v: number) => [fmtSleep(v * 3600), "Sommeil"]} labelFormatter={(v) => fmtDay(String(v))} />
            <Bar dataKey="sleep_h" fill="var(--hero)" radius={[8, 8, 8, 8]} maxBarSize={16} {...chartAnim()} />
          </BarChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>Pas · 14 jours</h3>
        <ChartBox height={130}>
          <BarChart data={m}>
            <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v, { day: "numeric" })} {...axis} />
            <YAxis width={36} {...axis} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => [fmtNum(v), "Pas"]} labelFormatter={(v) => fmtDay(String(v))} />
            <Bar dataKey="steps" fill="var(--caramel)" radius={[8, 8, 8, 8]} maxBarSize={16} {...chartAnim()} />
          </BarChart>
        </ChartBox>
        <p className="prose muted" style={{ marginTop: 6 }}>Beaucoup plus de pas que d'habitude = plus de calories brûlées : l'app en tient compte.</p>
      </div>
      {d.garmin.state !== "ok" && <p className="prose muted" style={{ margin: "0 6px" }}>Garmin n'est pas connecté : voir Réglages.</p>}
    </Sheet>
  );
}
