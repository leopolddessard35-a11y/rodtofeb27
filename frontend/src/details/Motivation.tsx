import { useState } from "react";
import type { Dashboard, LiftRecord, Source } from "../api";
import { api } from "../api";
import { Sheet } from "../components/Sheet";
import { Tile } from "../components/Tile";
import { fmtDay, fmtNum, fmtSigned } from "../format";
import { Icon } from "../components/Icons";

type P = { d: Dashboard; onClose: () => void };

const since = (s: Source) =>
  s.last == null ? "jamais" : s.days === 0 ? "aujourd'hui" : s.days === 1 ? "hier" : `il y a ${s.days} jours`;

export function SourcesDetail({ d, onClose }: P) {
  return (
    <Sheet title="Connexions" onClose={onClose}>
      <div className="section rows">
        {d.sources.map((s) => (
          <div key={s.id}>
            <span className={`status-dot ${s.state === "ok" ? "ok" : s.state === "late" ? "late" : ""}`} />
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{s.label}</div>
              {s.hint && <div className="muted">{s.hint}</div>}
            </span>
            <span className="v">{since(s)}</span>
          </div>
        ))}
      </div>
      <div className="section">
        <h3>Comment c'est vérifié</h3>
        <p className="prose muted">Orange si Garmin n'envoie rien depuis 2 jours, Yazio ou la sauvegarde depuis 3 jours, Liftosaur depuis 8 jours. Rien n'est perdu : tout se rattrape au prochain envoi.</p>
      </div>
    </Sheet>
  );
}

/** Banner shown only when a connected source has gone quiet. */
export function SourcesAlert({ d, onOpen }: { d: Dashboard; onOpen: () => void }) {
  const late = d.sources.filter((s) => s.state === "late");
  if (!late.length) return null;
  return (
    <button className="tile wide full alert" onClick={onOpen} aria-label="Connexions à vérifier — détails">
      <div className="top"><span className="label">À vérifier</span><span className="go" aria-hidden>↗</span></div>
      {late.map((s) => (
        <div key={s.id} className="alert-line"><span className="status-dot late" /><strong>{s.label}</strong><span className="muted">{s.hint}</span></div>
      ))}
    </button>
  );
}

const SEEN = "rtf27-record-seen";

/** One celebration at a time: a fresh record first, otherwise the Sunday review. */
export function Celebration({ d, onReview }: { d: Dashboard; onReview: () => void }) {
  const r = d.new_record;
  const key = r ? `${r.exercise}|${r.date}` : "";
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN));
  if (r && seen !== key) return <RecordCard r={r} onThanks={() => { localStorage.setItem(SEEN, key); setSeen(key); }} />;
  return <ReviewTile d={d} onOpen={onReview} />;
}

function RecordCard({ r, onThanks }: { r: LiftRecord; onThanks: () => void }) {
  return (
    <section className="tile wide full record" aria-live="polite">
      <div className="confetti" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>
      <div className="top">
        <span className="label"><Icon name="trophy" /> Nouveau record</span>
        <button className="btn small ghost" onClick={onThanks}>Merci !</button>
      </div>
      <strong className="plan-title">{r.label} : {r.text}</strong>
      <div className="muted">{fmtDay(r.date, { weekday: "long", day: "numeric", month: "long" })} · ta meilleure performance sur cet exercice.</div>
    </section>
  );
}

export function ReviewTile({ d, onOpen }: { d: Dashboard; onOpen: () => void }) {
  const r = d.weekly_review;
  if (!r) return null;
  return (
    <Tile label={`Bilan de la semaine · ${fmtDay(r.start)} – ${fmtDay(r.end)}`} className="wide full review" onOpen={onOpen}>
      <strong className="plan-title">{r.highlight}</strong>
      <div className="review-stats">
        <span><b>{r.sessions}</b><small>séances</small></span>
        <span><b>{r.weight_change == null ? "—" : fmtSigned(r.weight_change, 1)}</b><small>kg</small></span>
        <span><b>{fmtNum(r.avg_kcal)}</b><small>kcal / j</small></span>
      </div>
      <div className="muted">{r.next_goal}</div>
    </Tile>
  );
}

export function ReviewDetail({ d, onClose }: P) {
  const r = d.weekly_review!;
  return (
    <Sheet title="Bilan de la semaine" onClose={onClose}>
      <div className="section">
        <div className="muted">Du {fmtDay(r.start, { weekday: "long", day: "numeric" })} au {fmtDay(r.end, { weekday: "long", day: "numeric", month: "long" })}</div>
        <p className="prose" style={{ fontWeight: 600, marginTop: 8 }}>{r.highlight}</p>
      </div>
      <div className="section rows">
        <div><span className="grow">Séances</span><span className="v">{r.sessions} {r.held ? "· tenue ✓" : ""}</span></div>
        <div><span className="grow">Poids (tendance)</span><span className="v">{r.weight_change == null ? "pas assez de pesées" : `${fmtSigned(r.weight_change, 2)} kg`}</span></div>
        <div><span className="grow">Calories moyennes</span><span className="v">{fmtNum(r.avg_kcal)} {r.kcal_target ? `/ ${fmtNum(r.kcal_target)}` : ""}</span></div>
        <div><span className="grow">Jours notés</span><span className="v">{r.logged_days} / 7</span></div>
      </div>
      {r.records.length > 0 && (
        <div className="section rows">
          {r.records.map((x) => <div key={x.exercise + x.date}><span className="grow"><Icon name="trophy" /> {x.label}</span><span className="v">{x.text}</span></div>)}
        </div>
      )}
      <div className="section">
        <h3>Pour la semaine qui vient</h3>
        <p className="prose">{r.next_goal}</p>
      </div>
    </Sheet>
  );
}

export function MilestonesTile({ d, onOpen }: { d: Dashboard; onOpen: () => void }) {
  const ms = d.milestones;
  const done = ms.filter((m) => m.done).length;
  const next = [...ms].filter((m) => !m.done).sort((a, b) => b.progress - a.progress)[0];
  return (
    <Tile label="Étapes vers le 1er février" className="wide compact" onOpen={onOpen}>
      <div className="milestone-row">
        <div className="badges" aria-hidden>{ms.filter((m) => m.done).slice(-6).map((m) => <span key={m.id}><Icon name={m.icon} /></span>)}</div>
        <div className="num s">{done}<small>/ {ms.length}</small></div>
      </div>
      {next && (
        <>
          <div className="muted">Prochaine : <Icon name={next.icon} /> {next.label} · {Math.round(next.progress * 100)} %</div>
          <div className="meter"><span style={{ width: `${next.progress * 100}%` }} /></div>
        </>
      )}
    </Tile>
  );
}

export function MilestonesDetail({ d, onClose }: P) {
  return (
    <Sheet title="Étapes" onClose={onClose}>
      <div className="section">
        <p className="prose">Chaque étape se garde pour toujours : une semaine plus calme n'en retire aucune.</p>
      </div>
      <div className="section">
        <ul className="milestones">
          {d.milestones.map((m) => (
            <li key={m.id} className={m.done ? "done" : ""}>
              <span className="ico" aria-hidden>{m.done ? <Icon name={m.icon} /> : "○"}</span>
              <span className="grow">
                <span>{m.label}</span>
                {!m.done && <span className="meter"><span style={{ width: `${m.progress * 100}%` }} /></span>}
              </span>
              <span className="v">{m.done ? "✓" : `${Math.round(m.progress * 100)} %`}</span>
            </li>
          ))}
        </ul>
      </div>
      {d.records.length > 0 && (
        <div className="section">
          <h3>Derniers records</h3>
          <div className="rows">
            {d.records.map((x) => (
              <div key={x.exercise + x.date}>
                <span className="grow">{x.label}<div className="muted">{fmtDay(x.date, { day: "numeric", month: "short" })}</div></span>
                <span className="v">{x.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

export function ExportButton() {
  return (
    <a className="btn dark block" href={api.exportUrl} download style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>
      Exporter mes données (CSV)
    </a>
  );
}
