import type { Volume } from "../api";
import { MUSCLES, fmtNum } from "../format";

const MAX = 20;

export function VolumeBars({ volume }: { volume: Volume }) {
  return (
    <div className="bars">
      {MUSCLES.map((m) => {
        const v = volume[m.key];
        return (
          <div className="bar" key={m.key}>
            <span className="name">{m.label}</span>
            <span className="track" aria-label={`${m.label} : ${fmtNum(v, 1)} séries`}>
              <span className="fill" style={{ width: `${Math.min(100, (v / MAX) * 100)}%`, background: m.color }} />
            </span>
            <span className="num">{fmtNum(v, 0)}</span>
          </div>
        );
      })}
    </div>
  );
}
