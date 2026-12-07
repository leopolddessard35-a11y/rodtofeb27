import { useState } from "react";
import type { Dashboard } from "../api";
import { BodyMap } from "../components/BodyMap";
import { Sheet } from "../components/Sheet";
import { cellLevel, statusText } from "../fatigue";
import { fmtDay } from "../format";

const since = (iso: string | null, today: string) => {
  if (!iso) return "pas de séance récente";
  const n = Math.round((Date.parse(today) - Date.parse(iso)) / 864e5);
  return n <= 0 ? "travaillé aujourd'hui" : n === 1 ? "travaillé hier" : `travaillé il y a ${n} j`;
};

export function FatigueDetail({ d, onClose }: { d: Dashboard; onClose: () => void }) {
  const ms = d.fatigue.muscles;
  const days = ms[0]?.days ?? [];
  const today = d.today;
  const [sel, setSel] = useState<string>(ms[0]?.muscle ?? "");
  const cur = ms.find((m) => m.muscle === sel);
  return (
    <Sheet title="Fatigue par muscle" onClose={onClose}>
      <div className="section">
        <h3>Sur le corps</h3>
        <BodyMap muscles={ms} size="lg" selected={sel} onSelect={setSel} />
        <p className="bodymap-cap" aria-live="polite">{cur ? <><b>{cur.label}</b> · {statusText(cur)}</> : "Touche un muscle"}</p>
        <div className="flegend" aria-hidden>
          <span>Frais</span>
          {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`fcell l${l}`} />)}
          <span>Sollicité</span>
        </div>
      </div>
      <div className="section">
        <h3>Jour après jour</h3>
        <div className="fgrid" role="table" aria-label="Fatigue par muscle et par jour">
          <div className="fgrid-row head" role="row">
            <span />
            {days.map((x) => (
              <span key={x.date} className={`${x.date === today ? "today" : ""} ${x.forecast ? "fc" : ""}`} role="columnheader">
                {fmtDay(x.date, { weekday: "narrow" })}
              </span>
            ))}
          </div>
          {ms.map((m) => (
            <div className="fgrid-row" role="row" key={m.muscle}>
              <span className="fl">{m.label}</span>
              {m.days.map((x) => (
                <span
                  key={x.date} role="cell"
                  className={`fcell l${cellLevel(x.fatigue)} ${x.date === today ? "today" : ""} ${x.forecast ? "fc" : ""}`}
                  aria-label={`${m.label}, ${fmtDay(x.date, { weekday: "long" })} : ${x.fatigue} %`}
                />
              ))}
            </div>
          ))}
        </div>
        <p className="prose muted" style={{ marginTop: 10 }}>
          Chaque case montre l'état du muscle à 18 h, juste avant la séance du soir. Les deux dernières colonnes (en pointillés) sont une prévision si tu ne fais rien de plus.
        </p>
      </div>

      <div className="section rows">
        {ms.map((m) => (
          <div key={m.muscle}>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{m.label}</div>
              <div className="muted">{since(m.last_trained, today)}</div>
            </span>
            <span className="v">{statusText(m)}</span>
          </div>
        ))}
      </div>

      <div className="section">
        <h3>Comment c'est calculé</h3>
        <p className="prose">
          Chaque série sérieuse fatigue le muscle qu'elle travaille (le principal à fond, les muscles d'appoint de moitié, un peu plus si la série était dure).
          La fatigue baisse ensuite de moitié environ toutes les 20 à 30 heures, selon le muscle.
        </p>
        <p className="prose muted">
          C'est une estimation, pas une mesure : ton sommeil, ton alimentation et ton ressenti comptent plus. Si un muscle te semble frais alors qu'il est « sollicité », fie-toi à toi.
        </p>
      </div>
    </Sheet>
  );
}
