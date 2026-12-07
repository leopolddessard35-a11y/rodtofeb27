import { chartAnim } from "../motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Bar, BarChart, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { api, isQueued } from "../api";
import { CountUp } from "../components/CountUp";
import { Dial } from "../components/Dial";
import { Sheet } from "../components/Sheet";
import { LoadError } from "../components/LoadError";
import { Tile } from "../components/Tile";
import { useToast } from "../components/Toast";
import { ChartBox, tooltipStyle } from "../details/charts";
import { fmtDay, fmtNum, isoToday } from "../format";
import { Icon } from "../components/Icons";

const axis = { tickLine: false, axisLine: false, tick: { fontSize: 11 } } as const;

function AddDay({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ date: isoToday(), kcal: "", protein: "", carbs: "", fat: "" });
  const save = useMutation({
    mutationFn: api.saveNutrition,
    onSuccess: (r) => {
      qc.invalidateQueries();
      onClose();
      toast({ text: isQueued(r) ? "Journée gardée sur l'iPhone, envoyée dès que le Mac répond" : "Journée enregistrée ✓" });
    },
  });
  return (
    <Sheet title="Ajouter une journée" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const num = (v: string) => (v ? Number(v) : null);
          save.mutate({ date: f.date, kcal: Number(f.kcal), protein_g: num(f.protein), carbs_g: num(f.carbs), fat_g: num(f.fat) });
        }}
      >
        <div className="section">
          <div className="field">
            <label htmlFor="n-date">Jour</label>
            <input id="n-date" type="date" value={f.date} max={isoToday()} onChange={(e) => setF({ ...f, date: e.target.value })} style={{ width: 160 }} />
          </div>
          <div className="field">
            <label htmlFor="n-kcal">Calories</label>
            <input id="n-kcal" inputMode="numeric" placeholder="2800" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="field">
            <label htmlFor="n-prot">Protéines (g)</label>
            <input id="n-prot" inputMode="numeric" placeholder="130" value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="field">
            <label htmlFor="n-carbs">Glucides (g)</label>
            <input id="n-carbs" inputMode="numeric" placeholder="350" value={f.carbs} onChange={(e) => setF({ ...f, carbs: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="field">
            <label htmlFor="n-fat">Lipides (g)</label>
            <input id="n-fat" inputMode="numeric" placeholder="90" value={f.fat} onChange={(e) => setF({ ...f, fat: e.target.value.replace(/\D/g, "") })} />
          </div>
        </div>
        <p className="prose muted" style={{ margin: "0 6px 14px" }}>Pour corriger ou ajouter un jour à la main. Une journée déjà présente est remplacée.</p>
        <button className="btn primary block" type="submit" disabled={!f.kcal || save.isPending}>Enregistrer</button>
      </form>
    </Sheet>
  );
}

/** Any photo format (Safari decodes HEIC), scaled down: a screenshot is read in well under a second. */
async function toPng(file: File, maxWidth = 1400): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxWidth / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Image illisible."))), "image/png"));
}

function CaptureButton({ day }: { day: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const read = useMutation({
    mutationFn: async (file: File) => api.readCapture(await toPng(file), day),
    onSuccess: (r) => {
      qc.invalidateQueries();
      toast({ text: `${r.message} ✓` });
    },
  });
  return (
    <>
      <input ref={input} type="file" accept="image/*" hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) read.mutate(f);
        }} />
      <button className="btn block" style={{ marginTop: 14 }} disabled={read.isPending} onClick={() => input.current?.click()}>
        {read.isPending ? "Lecture de la capture…" : <><Icon name="camera" /> Importer une capture de Yazio</>}
      </button>
      <p className="prose muted" style={{ margin: "8px 6px 0", fontSize: 13 }}>
        Si Santé reste vide : capture le résumé du Journal de Yazio, puis choisis-la ici. La photo est lue puis oubliée, elle n'est pas enregistrée.
      </p>
    </>
  );
}

function History({ kind, onClose }: { kind: "kcal" | "protein"; onClose: () => void }) {
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const days = useQuery({ queryKey: ["nutrition", 28], queryFn: () => api.nutrition(28) });
  const n = dash.data?.nutrition;
  const data = [...(days.data?.days ?? [])].reverse();
  const isK = kind === "kcal";
  const target = isK ? n?.kcal_target : n?.protein_target_g;
  return (
    <Sheet title={isK ? "Calories" : "Protéines"} onClose={onClose}>
      <div className="section">
        <div className="num">{fmtNum(isK ? n?.avg_kcal_7d : n?.avg_protein_7d)}<small>{isK ? "kcal" : "g"} / jour (7 j)</small></div>
        <div className="muted" style={{ marginTop: 6 }}>Objectif {fmtNum(target)} {isK ? "kcal" : "g"}</div>
      </div>
      <div className="section">
        <h3>4 dernières semaines</h3>
        <ChartBox height={190}>
          <BarChart data={data}>
            <XAxis dataKey="date" tickFormatter={(v) => fmtDay(v, { day: "numeric" })} minTickGap={12} {...axis} />
            <YAxis width={40} {...axis} />
            {target && <ReferenceLine y={target} stroke="var(--ink-2)" strokeDasharray="4 4" />}
            <Tooltip {...tooltipStyle} labelFormatter={(v) => fmtDay(String(v), { weekday: "short", day: "numeric", month: "short" })}
              formatter={(v: number) => [`${fmtNum(v)} ${isK ? "kcal" : "g"}`, isK ? "Calories" : "Protéines"]} />
            <Bar dataKey={isK ? "kcal" : "protein_g"} fill={isK ? "var(--caramel)" : "var(--hero)"} radius={[6, 6, 6, 6]} maxBarSize={14} {...chartAnim()} />
          </BarChart>
        </ChartBox>
      </div>
      <div className="section">
        <h3>{isK ? "Pourquoi la moyenne" : "Le repère"}</h3>
        <p className="prose">
          {isK
            ? "Un jour à 2 200 puis un jour à 3 300, c'est pareil que deux jours à 2 750 pour ton poids. L'app regarde la moyenne sur 7 jours, pas chaque journée."
            : "Environ 1,8 g par kg de poids suffit pour construire du muscle. Pas besoin de plus : le reste en glucides, c'est plus facile pour prendre."}
        </p>
      </div>
      <div className="section rows">
        {[...data].reverse().slice(0, 10).map((x) => (
          <div key={x.date}>
            <span className="grow">{fmtDay(x.date, { weekday: "short", day: "numeric", month: "short" })}</span>
            <span className="v">{fmtNum(isK ? x.kcal : x.protein_g)} {isK ? "kcal" : "g"}{isK && x.protein_g != null ? ` · P ${fmtNum(x.protein_g)} G ${fmtNum(x.carbs_g)} L ${fmtNum(x.fat_g)}` : ""}</span>
          </div>
        ))}
        {data.length === 0 && <div className="muted">Aucune journée. Importe une capture de Yazio depuis cet onglet.</div>}
      </div>
    </Sheet>
  );
}

function LoggedDetail({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Suivi Yazio" onClose={onClose}>
      <div className="section">
        <h3>Pourquoi c'est utile</h3>
        <p className="prose">L'app a besoin d'au moins 4 jours sur 7 pour juger tes calories. En dessous, elle préfère ne rien conseiller plutôt que se tromper.</p>
        <p className="prose muted">Pas besoin d'être parfait : une estimation rapide vaut mieux qu'un jour vide.</p>
      </div>
      <div className="section">
        <h3>Importer tes calories</h3>
        <p className="prose">Une capture du Journal de Yazio par jour suffit : le bouton « Importer une capture de Yazio » de cet onglet lit les chiffres.</p>
        <p className="prose muted">Tu peux aussi saisir un jour à la main avec le bouton +.</p>
      </div>
    </Sheet>
  );
}

type Open = null | "add" | "kcal" | "protein" | "logged";

export function Nutrition() {
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const days = useQuery({ queryKey: ["nutrition", 7], queryFn: () => api.nutrition(7) });
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const d = dash.data;
  if (dash.isError && !d) return <LoadError error={dash.error} onRetry={() => dash.refetch()} />;
  if (!d) return <div className="tiles"><div className="skeleton wide" /><div className="skeleton" /><div className="skeleton" /></div>;
  const n = d.nutrition;
  const eaten = n.today.kcal;
  const left = eaten != null && n.kcal_target ? n.kcal_target - eaten : null;
  const pRatio = n.avg_protein_7d && n.protein_target_g ? Math.min(1, n.avg_protein_7d / n.protein_target_g) : 0;
  const logged = new Set((days.data?.days ?? []).filter((x) => x.kcal).map((x) => x.date));
  const week = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(`${d.today}T12:00:00`);
    t.setDate(t.getDate() - 6 + i);
    return t.toISOString().slice(0, 10);
  });

  return (
    <>
      <header className="head">
        <div>
          <div className="eyebrow">Aujourd'hui</div>
          <h1>Nutrition</h1>
        </div>
        <button className="round accent" aria-label="Ajouter une journée" onClick={() => setOpen("add")}>+</button>
      </header>

      <div className="tiles">
        <Tile label="Calories aujourd'hui" dark className="wide" onOpen={() => setOpen("kcal")}>
          <Dial value={eaten != null && n.kcal_target ? Math.min(1, eaten / n.kcal_target) : 0} size={220} onDark>
            <div>
              {left == null ? (
                <>
                  <div className="muted">reste</div>
                  <div className="num xl">{fmtNum(n.kcal_target)}</div>
                  <div className="muted">rien d'importé encore</div>
                </>
              ) : left > 0 ? (
                <>
                  <div className="muted">reste</div>
                  <div className="num xl"><CountUp value={left} format={(v) => fmtNum(v)} /></div>
                  <div className="muted">kcal · {fmtNum(eaten)} / {fmtNum(n.kcal_target)}</div>
                </>
              ) : (
                <>
                  <div className="muted">objectif atteint</div>
                  <div className="num xl"><CountUp value={eaten ?? 0} format={(v) => fmtNum(v)} /></div>
                  <div className="muted">kcal{left < 0 ? ` · +${fmtNum(-left)}` : ""}</div>
                </>
              )}
            </div>
          </Dial>
          {d.refuel.status === "gap" && <p className="hero-note">{d.refuel.message.replace(/^.*?(Idée)/, "$1")}</p>}
        </Tile>

        <Tile label="Macros du jour" className="wide compact" onOpen={() => setOpen("protein")}>
          <div className="macros">
            <span><b>{fmtNum(n.today.protein_g)}</b><small>prot. g{n.protein_target_g ? ` / ${fmtNum(n.protein_target_g)}` : ""}</small></span>
            <span><b>{fmtNum(n.today.carbs_g)}</b><small>gluc. g</small></span>
            <span><b>{fmtNum(n.today.fat_g)}</b><small>lip. g</small></span>
          </div>
          {n.today.kcal == null && <div className="muted">Pas encore reçu de Yazio aujourd'hui.</div>}
        </Tile>

        <Tile label="Moyenne 7 jours" onOpen={() => setOpen("logged")}>
          <div className="num s"><CountUp value={n.avg_kcal_7d} format={(v) => fmtNum(v)} /><small>kcal</small></div>
          <div className="muted">sur {fmtNum(n.kcal_target)} · {n.logged_days_7d}/7 jours notés</div>
          <span className="spacer" />
          <div className="days7" aria-hidden>{week.map((w) => <span key={w} className={logged.has(w) ? "on" : ""} />)}</div>
        </Tile>

        <Tile label="Protéines 7 jours" onOpen={() => setOpen("protein")}>
          <div className="num s"><CountUp value={n.avg_protein_7d} format={(v) => fmtNum(v)} /><small>g</small></div>
          <div className="muted">sur {fmtNum(n.protein_target_g)} g · G {fmtNum(n.avg_carbs_7d)} · L {fmtNum(n.avg_fat_7d)}</div>
          <span className="spacer" />
          <div className="meter"><span style={{ width: `${pRatio * 100}%`, background: "var(--hero)" }} /></div>
        </Tile>

      </div>

      <CaptureButton day={d.today} />

      {open === "add" && <AddDay onClose={close} />}
      {(open === "kcal" || open === "protein") && <History kind={open} onClose={close} />}
      {open === "logged" && <LoggedDetail onClose={close} />}
    </>
  );
}
