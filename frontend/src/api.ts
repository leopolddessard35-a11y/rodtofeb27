export type Muscle = "pecs" | "dos" | "epaules" | "bras" | "abdos";
export type Volume = Record<Muscle, number>;

export interface Recommendation {
  id: number | null;
  kind: "increase" | "decrease" | "hold" | "consolidate" | "insufficient_data";
  delta_kcal: number;
  trend_kg_per_week: number | null;
  message: string;
  notes: string[];
  tips: string[];
  kcal_target: number | null;
}

export interface LiftSession {
  date: string;
  e1rm: number;
  best_set: { weight_kg: number | null; reps: number };
}

export interface KeyLift {
  exercise: string;
  label: string;
  sessions: LiftSession[];
  stalled: boolean;
  range: [number, number];
  next: { weight_kg: number | null; reps: number; kind: "reps" | "weight"; text: string } | null;
  next_by_type?: Record<string, string>;
}

export interface Refuel {
  status: "no_target" | "early" | "unlogged" | "gap" | "ok";
  gap: number | null;
  message: string;
  ideas: string[];
}

export interface TodayPlan {
  kind: "seance" | "renfo" | "done";
  title: string;
  text: string;
  next_day: string;
  preset_id: string | null;
}

export interface Week {
  start: string;
  sessions: number;
  held: boolean;
  current: boolean;
}

export interface GarminStatus {
  state: "ok" | "needs_login" | "error";
  last_sync: string | null;
  error: string | null;
}

export interface Source {
  id: "garmin" | "liftosaur" | "yazio" | "backup";
  label: string;
  state: "ok" | "late" | "never";
  last: string | null;
  days: number | null;
  hint: string;
}

export interface LiftRecord { exercise: string; label: string; date: string; text: string; e1rm: number }

export interface Milestone { id: string; icon: string; label: string; done: boolean; progress: number }

export interface WeeklyReview {
  start: string;
  end: string;
  sessions: number;
  held: boolean;
  avg_kcal: number | null;
  kcal_target: number | null;
  logged_days: number;
  weight_change: number | null;
  records: LiftRecord[];
  highlight: string;
  next_goal: string;
}

export interface Dashboard {
  sources: Source[];
  new_record: LiftRecord | null;
  records: LiftRecord[];
  weekly_review: WeeklyReview | null;
  milestones: Milestone[];
  today: string;
  goal_date: string;
  days_left: number;
  message_of_day: string;
  consistency: { weeks: Week[]; held_count: number; total: number; active_days_month: number; active_days_total: number };
  weight: {
    trend: number | null;
    slope_kg_per_week: number | null;
    palier: { level_kg: number; since: string; days_held: number } | null;
    points: { date: string; weight: number | null; trend: number }[];
  };
  recommendation: Recommendation;
  nutrition: {
    avg_kcal_7d: number | null;
    avg_protein_7d: number | null;
    logged_days_7d: number;
    kcal_target: number | null;
    protein_target_g: number | null;
    avg_carbs_7d: number | null;
    avg_fat_7d: number | null;
    today: { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; gap: number | null };
  };
  refuel: Refuel;
  today_plan: TodayPlan;
  setup: { goals: boolean; access: boolean; garmin: boolean; liftosaur: boolean; yazio: boolean };
  volume_week: Volume;
  volume_history: ({ week_start: string } & Volume)[];
  key_lifts: KeyLift[];
  stall_alert: { exercise: string; message: string } | null;
  fatigue: import("./fatigue").FatigueOverview;
  program_update?: { pending: boolean; count: number };
  latest_metrics: {
    date: string;
    weight_kg: number | null;
    steps: number | null;
    sleep_seconds: number | null;
    sleep_score: number | null;
    body_battery_high: number | null;
  } | null;
  recent_metrics: {
    date: string;
    weight_kg: number | null;
    steps: number | null;
    sleep_seconds: number | null;
    sleep_score: number | null;
    body_battery_high: number | null;
  }[];
  last_backup: string | null;
  garmin: GarminStatus;
  onboarded: boolean;
}

export interface Preset {
  id: string;
  name: string;
  duration: string;
  icon: string;
  exercises: { name: string; sets: number; reps?: number; seconds?: number }[];
}

export interface WorkoutSummary {
  id: number;
  date: string;
  source: "liftosaur" | "compensation" | "manual" | "rescue";
  label: string | null;
  exercises: { name: string; sets: number; best: { weight_kg: number; reps: number } | null }[];
}

export interface Settings {
  kcal_target: number | null;
  protein_target_g: number | null;
  start_weight_kg: number | null;
  key_lifts: string[];
  lower_body_rest: boolean;
  rest_evenings: number[];
  dumbbells: number[];
  onboarded: boolean;
}

export interface ProgramExercise { name: string; label: string; scheme: string }

export interface ProgramDay {
  name: string;
  exercises: ProgramExercise[];
}

export interface NutritionDay {
  date: string;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: string;
}

export interface NotifyConfig {
  channel: "none" | "gmail" | "ntfy";
  gmail_user: string;
  gmail_to: string;
  ntfy_topic: string;
  events: { session: boolean; program: boolean; weighin: boolean; backup?: boolean };
  has_password: boolean;
  last_error: string | null;
  last_sent: string | null;
}

export interface WeighInRow {
  id: number;
  at: string;
  weight_kg: number;
  source: string;
  counts: boolean;
}

export interface ProgramUpdate {
  pending: boolean;
  changes: { day: string; label: string; before: string; after: string }[];
}

export interface ImportResult {
  workouts_added: number;
  workouts_skipped: number;
  sets_added: number;
  lower_body_exercises: string[];
  already_imported: boolean;
  workout_ids?: number[];
}

export const OFFLINE = "Mac injoignable. Il dort peut-être, ou tu n'es pas sur le même Wi-Fi.";

import type { ScanResult } from "./scanMessage";
import { enqueue, flushOutbox, outbox, queueable, recallGet, rememberGet, setOffline } from "./offline";

const GATEWAY = [502, 503, 504];
const TIMEOUT_MS = 15_000; // a sleeping Mac behind Tailscale never answers: don't spin forever

/** An entry kept on the phone while the Mac is unreachable (sent as soon as it answers). */
export const QUEUED_TEXT = "gardé sur l'iPhone, envoyé dès que le Mac répond";
export const isQueued = (r: unknown): boolean => !!r && typeof r === "object" && (r as { queued?: boolean }).queued === true;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  let res: Response;
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  const unreachable = (): T => {
    setOffline(true);
    if (method === "GET") {
      const kept = recallGet(path);
      if (kept) return kept.data as T;
    } else if (queueable(method, path) && (init?.body == null || typeof init.body === "string")) {
      return enqueue(method, path, init?.body as string | undefined) as T;
    }
    throw new Error(OFFLINE);
  };
  try {
    res = await fetch(path, ctrl ? { ...init, signal: ctrl.signal } : init);
  } catch {
    return unreachable(); // Safari says only "Load failed"
  } finally {
    if (timer) clearTimeout(timer);
  }
  // Tailscale answers 502 for the app when the Mac is awake but the app is not running.
  if (GATEWAY.includes(res.status)) return unreachable();
  setOffline(false);
  if (outbox().length) void flushOutbox();
  if (res.status === 401 && !path.startsWith("/api/auth/login")) window.dispatchEvent(new Event("rtf27-auth"));
  if (!res.ok) {
    let detail: unknown = "";
    try {
      detail = (await res.json()).detail ?? "";
    } catch {
      /* not json */
    }
    if (res.status === 405 || (res.status === 404 && detail === "Not Found")) {
      // Pages à jour mais serveur resté sur l'ancien code (mise à jour manuelle sans redémarrage).
      throw new Error("Le serveur du Mac n'est pas à jour. Redémarre-le : ./run.sh autostart-off puis ./run.sh autostart.");
    }
    if (typeof detail !== "string") detail = "Donnée refusée par l'app. Vérifie la saisie.";
    throw new Error((detail as string) || "Le serveur n'a pas répondu. Vérifie que l'app tourne sur le Mac.");
  }
  const data = (await res.json()) as T;
  if (method === "GET" && path.startsWith("/api/")) rememberGet(path, data);
  return data;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  dashboard: () => request<Dashboard>("/api/dashboard"),
  presets: () => request<Preset[]>("/api/compensation/presets"),
  logCompensation: (body: { preset_id: string; date?: string; effort?: "hard" | "easy" }) =>
    request<WorkoutSummary>("/api/compensation", json("POST", body)),
  workouts: (limit = 40) => request<WorkoutSummary[]>(`/api/workouts?limit=${limit}`),
  deleteWorkout: (id: number) => request<{ deleted: number }>(`/api/workouts/${id}`, json("DELETE")),
  settings: () => request<Settings>("/api/settings"),
  saveSettings: (body: Partial<Settings>) => request<Settings>("/api/settings", json("PUT", body)),
  nutrition: (days = 28) => request<{ days: NutritionDay[] }>(`/api/nutrition?days=${days}`),
  saveNutrition: (body: { date: string; kcal: number; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null }) =>
    request<{ saved: number }>("/api/nutrition/manual", json("POST", body)),
  version: () => request<{ version: number }>("/api/version"),
  authStatus: () => request<{ protected: boolean; authenticated: boolean; local: boolean; server?: boolean }>("/api/auth/status"),
  login: (code: string) => request<{ ok: boolean }>("/api/auth/login", json("POST", { code })),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", json("POST")),
  setCode: (code: string, current?: string) => request<{ protected: boolean }>("/api/auth/code", json("POST", { code, current })),
  removeCode: (current?: string) => request<{ protected: boolean }>("/api/auth/code", json("DELETE", { current })),
  accessKey: () => request<{ key: string }>("/api/auth/key"),
  rotateKey: () => request<{ key: string }>("/api/auth/key/rotate", json("POST")),
  readCapture: (image: Blob, date?: string) => {
    const body = new FormData();
    body.append("image", image, "capture.png");
    if (date) body.append("date", date);
    return request<{ message: string; kcal: number }>("/api/nutrition/screenshot", { method: "POST", body });
  },
  decide: (id: number, action: "apply" | "dismiss") =>
    request<{ status: string }>(`/api/recommendation/${id}/${action}`, json("POST")),
  importStatus: () => request<{ inbox_ready: boolean; last_auto_import: { at: string; workouts_added: number } | null; server?: boolean }>("/api/import/status"),
  importDiagnose: () => request<{ python: string; folders: { path: string; exists: boolean; error: string | null; files: string[] }[] }>("/api/import/diagnose"),
  scanNow: () => request<ScanResult>("/api/import/scan", json("POST")),
  garminSync: () => request<GarminStatus>("/api/garmin/sync", json("POST")),
  garminLogin: (body: { email: string; password: string }) =>
    request<{ state: "ok" | "needs_mfa" }>("/api/garmin/login", json("POST", body)),
  garminMfa: (code: string) => request<{ state: "ok" }>("/api/garmin/mfa", json("POST", { code })),
  rescue: (kind: "mini" | "rest") => request<WorkoutSummary>("/api/rescue", json("POST", { kind })),
  exportUrl: "/api/export",
  program: () => request<{ text: string; days: ProgramDay[]; update?: ProgramUpdate }>("/api/program"),
  claudeBrief: (id: number) => request<{ text: string }>(`/api/workouts/${id}/claude`),
  claudeInstructions: () => request<{ text: string }>("/api/claude/instructions"),
  weighins: () => request<WeighInRow[]>("/api/weighins"),
  addWeighin: (body: { weight_kg: number; at: string }) => request<{ id: number }>("/api/weighins", json("POST", body)),
  deleteWeighin: (id: number) => request<{ ok: boolean }>(`/api/weighins/${id}`, json("DELETE")),
  notify: () => request<NotifyConfig>("/api/notify"),
  saveNotify: (body: Partial<NotifyConfig> & { gmail_password?: string }) => request<NotifyConfig>("/api/notify", json("PUT", body)),
  testNotify: () => request<{ ok: boolean }>("/api/notify/test", json("POST")),
  programCopied: (text: string) => request<{ ok: boolean }>("/api/program/copied", json("POST", { text })),
  importLiftosaurText: (text: string) => request<ImportResult>("/api/import/liftosaur-text", json("POST", { text })),
  importLiftosaur: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<ImportResult>("/api/import/liftosaur", { method: "POST", body: fd });
  },
};
