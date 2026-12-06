import type { Volume } from "../api";
import { MUSCLES, fmtNum } from "../format";

const MAX = 24;
const ZONE = [10, 20];

export function VolumeBars({ volume }: { volume: Volume }) {
  return (
    <div>
      {MUSCLES.map((m) => {
        const v = volume[m.key];
        return (
          <div className="vbar" key={m.key}>
            <span className="name">{m.label}</span>
            <span className="track" aria-label={`${m.label} : ${fmtNum(v, 1)} séries`}>
              <span className="zone" style={{ left: `${(ZONE[0] / MAX) * 100}%`, width: `${((ZONE[1] - ZONE[0]) / MAX) * 100}%` }} />
              <span className="fill" style={{ width: `${Math.min(100, (v / MAX) * 100)}%`, background: m.color }} />
            </span>
            <span className="num">{fmtNum(v, v % 1 ? 1 : 0)}</span>
          </div>
        );
      })}
      <p className="foot" style={{ margin: "10px 0 0" }}>
        Séries effectives cette semaine. Zone verte : repère 10–20 séries, pas une obligation.
      </p>
    </div>
  );
}
