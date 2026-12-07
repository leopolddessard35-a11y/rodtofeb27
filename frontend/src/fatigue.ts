export interface MuscleFatigue {
  muscle: string;
  label: string;
  fatigue: number; // 0..100
  status: "ready" | "recovering" | "tired";
  ready_in_h: number | null;
  ready_at: string | null;
  last_trained: string | null;
  days: { date: string; fatigue: number; forecast: boolean }[];
}
export interface FatigueOverview { asof: string; muscles: MuscleFatigue[] }

export const readyIn = (h: number) => {
  const d = Math.floor(h / 24), r = h % 24;
  return d ? (r ? `${d} j ${r} h` : `${d} j`) : `${h} h`;
};

// No alarming words: a tired muscle is "sollicité", not "épuisé".
const WORD = { ready: "Prêt", recovering: "Récupère", tired: "Sollicité" } as const;

export const statusText = (m: Pick<MuscleFatigue, "status" | "ready_in_h">) =>
  m.ready_in_h ? `${WORD[m.status]} · prêt dans ${readyIn(m.ready_in_h)}` : WORD[m.status];

/** Five steps for the day-by-day grid (0 = fresh … 4 = most worked). */
export const cellLevel = (f: number) => (f < 10 ? 0 : f < 25 ? 1 : f < 45 ? 2 : f < 70 ? 3 : 4);
