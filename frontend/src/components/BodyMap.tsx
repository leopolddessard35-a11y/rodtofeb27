import { cellLevel, type MuscleFatigue } from "../fatigue";

interface Props {
  muscles: MuscleFatigue[];
  onSelect?: (muscle: string) => void;
  selected?: string;
  size?: "sm" | "lg";
}

type Seg = [number, number, number, number, number, number];

// Outline of the left half, from the top of the head down to the crotch; the right half is mirrored.
const START: [number, number] = [100, 10];
const HALF: Seg[] = [
  [89, 10, 84, 19, 85, 31], // skull
  [86, 42, 89, 49, 92, 52], // jaw
  [92, 54, 92, 56, 92, 58], // neck
  [86, 62, 72, 64, 62, 67], // trapezius slope
  [52, 70, 47, 80, 47, 94], // deltoid
  [45, 110, 43, 125, 42, 140], // upper arm
  [40, 155, 37, 170, 37, 182], // forearm
  [36, 192, 36, 202, 40, 208], // hand
  [44, 210, 47, 204, 46, 196],
  [46, 188, 47, 182, 48, 178], // wrist
  [51, 165, 54, 152, 55, 140], // inner forearm
  [56, 128, 59, 114, 63, 103], // inner upper arm to armpit
  [64, 103, 65, 103, 65, 104],
  [66, 120, 70, 138, 72, 150], // lats taper to the waist
  [71, 160, 68, 168, 68, 176], // hip
  [67, 200, 70, 225, 73, 250], // thigh
  [72, 275, 74, 305, 76, 325], // calf
  [76, 332, 86, 334, 90, 330], // foot
  [90, 310, 90, 280, 92, 252], // inner leg
  [94, 225, 96, 200, 98, 180], // inner thigh
  [99, 179, 100, 178, 100, 178],
];
const mx = (x: number) => 200 - x;
function silhouette(): string {
  const pts: [number, number][] = [START, ...HALF.map((s) => [s[4], s[5]] as [number, number])];
  let d = `M${START[0]} ${START[1]}`;
  for (const s of HALF) d += ` C${s.join(" ")}`;
  for (let i = HALF.length - 1; i >= 0; i--) {
    const [a, b, c, e] = HALF[i];
    const [px, py] = pts[i];
    d += ` C${mx(c)} ${e} ${mx(a)} ${b} ${mx(px)} ${py}`;
  }
  return d + " Z";
}
const BODY = silhouette();

type Part = { m: string | null; d: string };
// left half only (x < 100); m = null draws a neutral, untracked muscle (legs)
const FRONT: Part[] = [
  { m: null, d: "M70 182 C70 205 73 228 77 246 C82 250 88 250 92 246 C94 225 95 200 96 184 C88 180 78 178 70 182 Z" },
  { m: null, d: "M76 258 C75 280 77 305 79 321 L88 321 C88 300 89 278 90 258 C86 254 80 254 76 258 Z" },
  { m: "pecs", d: "M98.5 75 C90 71 76 72 66 79 C61 86 61 96 64 103 C70 110 80 114 90 113 C95 112 98 110 98.5 108 Z" },
  { m: "epaules", d: "M62 67.5 C52 70 47 80 47.5 95 C48 104 50 110 52 114 C56 106 60 97 64 89 C66 81 66 73 62 67.5 Z" },
  { m: "bras", d: "M50 112 C45 120 44 132 46 141 C50 145 56 143 58 137 C60 127 61 116 62 106 C57 105 53 107 50 112 Z" },
  { m: "bras", d: "M42 146 C39 158 37 170 37.5 180 L47.5 180 C50 168 53 156 55 144 C50 141 45 142 42 146 Z" },
  { m: "abdos", d: "M89 117 Q89 115 91 115 L98.5 115 L98.5 131 L89 131 Z" },
  { m: "abdos", d: "M89 133.5 L98.5 133.5 L98.5 148 L89 148 Z" },
  { m: "abdos", d: "M89.5 150.5 L98.5 150.5 L98.5 164 L89.5 164 Z" },
  { m: "abdos", d: "M90 166.5 L98.5 166.5 L98.5 178 C95 177 92 172 90 166.5 Z" },
  { m: "abdos", d: "M70 118 C76 115 82 114 86.5 116 L87.5 168 C80 165 75 160 73 152 C71 140 69 128 70 118 Z" },
];
const BACK: Part[] = [
  { m: null, d: "M70 174 C70 188 76 197 88 197 C95 197 99 191 99 183 L99 166 C90 164 78 166 70 174 Z" },
  { m: null, d: "M71 202 C71 220 74 236 77 248 L92 248 C94 230 95 214 96 202 C88 199 78 199 71 202 Z" },
  { m: null, d: "M75 258 C72 272 74 290 80 300 C85 302 89 298 90 290 C91 278 91 266 90 258 C85 254 79 254 75 258 Z" },
  { m: "dos", d: "M66 101 C72 96 82 96 88 100 C93 110 96 122 98 134 C96 144 94 152 92 160 C86 158 80 155 74 150 C70 140 67 118 66 101 Z" },
  { m: "dos", d: "M63 72 C72 74 82 82 88 96 C84 99 76 100.5 66.5 100.5 C63.5 92 62.5 82 63 72 Z" },
  { m: "dos", d: "M99.5 50 C96 56 92 60 88 62 C78 64 68 66 62 68 C70 74 80 82 88 96 C92 108 96 120 99.5 132 Z" },
  { m: "dos", d: "M99.5 136 L99.5 167 C96 167 93 165 92 161 C92 153 94 145 97 139 Z" },
  { m: "epaules", d: "M62 68 C52 70 47 80 47.5 95 C48 104 50 110 52 114 C56 104 60 94 66 86 C66 78 65 72 62 68 Z" },
  { m: "bras", d: "M50 112 C45 120 44 132 46 141 C50 145 56 143 58 137 C60 127 61 116 62 106 C57 105 53 107 50 112 Z" },
  { m: "bras", d: "M42 146 C39 158 37 170 37.5 180 L47.5 180 C50 168 53 156 55 144 C50 141 45 142 42 146 Z" },
];

function Figure({ parts, label, byMuscle, onSelect, selected, back }: {
  parts: Part[]; label: string; byMuscle: Map<string, MuscleFatigue>;
  onSelect?: (m: string) => void; selected?: string; back?: boolean;
}) {
  const half = (right: boolean) => (
    <g transform={right ? "matrix(-1 0 0 1 200 0)" : undefined}>
      {parts.map((p, i) => {
        if (!p.m) return <path key={i} d={p.d} className="bm-off" />;
        const m = p.m;
        const f = byMuscle.get(m)?.fatigue ?? 0;
        const cls = `bm l${cellLevel(f)}${selected === m ? " sel" : ""}${onSelect ? " tap" : ""}`;
        return <path key={i} d={p.d} className={cls} data-m={m} onClick={onSelect ? () => onSelect(m) : undefined} />;
      })}
    </g>
  );
  return (
    <figure className="bm-fig">
      <svg viewBox="30 4 140 334" role="img" aria-label={label}>
        <path d={BODY} className="bm-base" />
        {half(false)}
        {half(true)}
        <path d={back ? "M100 56 L100 176" : "M100 112 L100 178"} className="bm-line" />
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
      <Figure parts={FRONT} label={`Corps vu de face. Fatigue : ${summary}`} byMuscle={byMuscle} onSelect={onSelect} selected={selected} />
      <Figure parts={BACK} label={`Corps vu de dos. Fatigue : ${summary}`} byMuscle={byMuscle} onSelect={onSelect} selected={selected} back />
    </div>
  );
}
