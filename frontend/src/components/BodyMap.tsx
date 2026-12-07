import type { SVGProps } from "react";
import { cellLevel, type MuscleFatigue } from "../fatigue";

interface Props {
  muscles: MuscleFatigue[];
  onSelect?: (muscle: string) => void;
  selected?: string;
  size?: "sm" | "lg";
}

type Part = { m: string; shape: "path" | "ellipse"; attrs: SVGProps<SVGPathElement> & SVGProps<SVGEllipseElement> };
const P = (m: string, d: string): Part => ({ m, shape: "path", attrs: { d } });
const E = (m: string, cx: number, cy: number, rx: number, ry: number, rot = 0): Part => ({
  m, shape: "ellipse", attrs: { cx, cy, rx, ry, transform: rot ? `rotate(${rot} ${cx} ${cy})` : undefined },
});

// left half of each figure (x < 100); the right half is a mirror image
const FRONT: Part[] = [
  P("pecs", "M99 76 L99 113 Q82 121 66 108 Q63 90 75 79 Q88 72 99 76 Z"),
  E("epaules", 56, 82, 14, 17, -12),
  E("bras", 44, 124, 10.5, 27, 6),
  E("bras", 36, 178, 9, 27, 6),
  P("abdos", "M89 119 h10 v15 h-10 Z"),
  P("abdos", "M89 137 h10 v15 h-10 Z"),
  P("abdos", "M90 155 h9 v15 h-9 Z"),
  P("abdos", "M80 126 L87 122 L87 168 Q80 160 79 146 Z"),
];
const BACK: Part[] = [
  P("dos", "M99 60 L76 74 Q70 82 78 92 L99 104 Z"),
  P("dos", "M99 108 L75 96 Q64 114 70 138 Q78 160 99 170 Z"),
  E("epaules", 56, 82, 14, 17, -12),
  E("bras", 44, 124, 10.5, 27, 6),
  E("bras", 36, 178, 9, 27, 6),
];

const BASE_FRONT = [
  "M99 54 L99 64 Q76 66 62 76 Q52 100 60 150 L70 196 Q74 215 78 236 L99 236 Z",
  "M97 238 Q80 240 78 262 Q76 300 82 322 L96 322 Q98 290 97 238 Z",
];
const BASE_BACK = [
  "M99 54 L99 64 Q76 66 62 76 Q52 100 60 150 L70 196 Q74 215 78 236 L99 236 Z",
  "M97 238 Q80 240 78 262 Q76 300 82 322 L96 322 Q98 290 97 238 Z",
];

function Figure({ parts, base, label, byMuscle, onSelect, selected, back }: {
  parts: Part[]; base: string[]; label: string; byMuscle: Map<string, MuscleFatigue>;
  onSelect?: (m: string) => void; selected?: string; back?: boolean;
}) {
  const half = (key: string) => (
    <g key={key} transform={key === "r" ? "matrix(-1 0 0 1 200 0)" : undefined}>
      {base.map((d, i) => <path key={`b${i}`} d={d} className="bm-base" />)}
      {parts.map((p, i) => {
        const f = byMuscle.get(p.m)?.fatigue ?? 0;
        const cls = `bm l${cellLevel(f)}${selected === p.m ? " sel" : ""}${onSelect ? " tap" : ""}`;
        const common = { className: cls, "data-m": p.m, onClick: onSelect ? () => onSelect(p.m) : undefined };
        return p.shape === "path" ? <path key={i} {...p.attrs} {...common} /> : <ellipse key={i} {...p.attrs} {...common} />;
      })}
    </g>
  );
  return (
    <figure className="bm-fig">
      <svg viewBox="0 0 200 330" role="img" aria-label={label}>
        <circle cx="100" cy="30" r="16" className="bm-base" />
        {half("l")}
        {half("r")}
        {back && <path d="M100 62 L100 172" className="bm-spine" />}
      </svg>
      <figcaption>{back ? "Dos" : "Face"}</figcaption>
    </figure>
  );
}

export function BodyMap({ muscles, onSelect, selected, size = "sm" }: Props) {
  const byMuscle = new Map(muscles.map((m) => [m.muscle, m]));
  const summary = muscles.map((m) => `${m.label} ${m.fatigue} %`).join(", ");
  return (
    <div className={`bodymap ${size}`}>
      <Figure parts={FRONT} base={BASE_FRONT} label={`Corps vu de face. Fatigue : ${summary}`} byMuscle={byMuscle} onSelect={onSelect} selected={selected} />
      <Figure parts={BACK} base={BASE_BACK} label={`Corps vu de dos. Fatigue : ${summary}`} byMuscle={byMuscle} onSelect={onSelect} selected={selected} back />
    </div>
  );
}
