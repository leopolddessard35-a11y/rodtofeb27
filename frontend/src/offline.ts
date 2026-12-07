// Hors ligne : quand le Mac ne répond pas, l'iPhone montre les dernières données reçues et garde
// les saisies (pesée, séance collée, calories…) dans une file locale, envoyée dès que le Mac répond.
// Tout vit dans le localStorage de l'app : ça survit à la fermeture de l'app et au redémarrage.

const CACHE = "rtf27-cache:";
const OUTBOX = "rtf27-outbox";
const REJECTED = "rtf27-rejected";
const OFFLINE_SINCE = "rtf27-offline-since";
export const CHANGED = "rtf27-offline-change";

export interface QueuedItem {
  id: string;
  method: string;
  path: string;
  body?: string;
  label: string;
  at: string;
}

export interface RejectedItem extends QueuedItem {
  error: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d = new Date()) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const kg = (v: unknown) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`;

type Body = Record<string, unknown>;
interface Rule {
  label: (b: Body) => string;
  fill?: (b: Body) => Body; // fixes the moment of the entry now, not when it is finally sent
  placeholder: Body;
}

/** The entries that can wait for the Mac. Anything else (Garmin, code, settings…) needs it right away. */
const RULES: Record<string, Rule> = {
  "POST /api/weighins": {
    label: (b) => `Pesée ${kg(b.weight_kg)}`,
    fill: (b) => ({ ...b, at: b.at || localTime() }),
    placeholder: { id: -1 },
  },
  "POST /api/import/liftosaur-text": {
    label: () => "Séance Liftosaur collée",
    placeholder: { workouts_added: 0, workouts_skipped: 0, sets_added: 0, lower_body_exercises: [], already_imported: false, workout_ids: [] },
  },
  "POST /api/nutrition/manual": {
    label: (b) => `Calories du ${String(b.date).slice(8, 10)}/${String(b.date).slice(5, 7)} : ${b.kcal} kcal`,
    placeholder: { saved: 0 },
  },
  "POST /api/compensation": {
    label: () => "Séance de renfo",
    fill: (b) => ({ ...b, date: b.date || localDay() }),
    placeholder: { id: -1 },
  },
  "POST /api/rescue": {
    label: (b) => (b.kind === "rest" ? "Repos validé" : "Minimum fait"),
    fill: (b) => ({ ...b, date: b.date || localDay() }),
    placeholder: { id: -1 },
  },
};

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // full: the caller decides what to drop
  }
}

const changed = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED));
};

// --- dernières données reçues ---

export function rememberGet(path: string, data: unknown): void {
  const entry = { at: new Date().toISOString(), data };
  if (write(CACHE + path, entry)) return;
  // Plus de place : on oublie les autres copies (la file d'attente, elle, n'est jamais touchée).
  for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE)) localStorage.removeItem(k);
  write(CACHE + path, entry);
}

export function recallGet(path: string): { at: string; data: unknown } | null {
  return read(CACHE + path, null);
}

// --- état de la connexion ---

export function offlineSince(): string | null {
  return read<string | null>(OFFLINE_SINCE, null);
}

export function setOffline(off: boolean): void {
  const was = offlineSince();
  if (off && !was) write(OFFLINE_SINCE, new Date().toISOString());
  else if (!off && was) localStorage.removeItem(OFFLINE_SINCE);
  else return;
  changed();
}

// --- file d'attente ---

export const outbox = () => read<QueuedItem[]>(OUTBOX, []);
export const rejected = () => read<RejectedItem[]>(REJECTED, []);

export function queueable(method: string, path: string): boolean {
  return `${method.toUpperCase()} ${path}` in RULES;
}

/** Keep an entry on the phone. Returns the stand-in answer the screen gets meanwhile. */
export function enqueue(method: string, path: string, body?: string): Body {
  const rule = RULES[`${method.toUpperCase()} ${path}`];
  let data: Body = {};
  try {
    data = body ? (JSON.parse(body) as Body) : {};
  } catch {
    /* not json */
  }
  if (rule.fill) data = rule.fill(data);
  const item: QueuedItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    method: method.toUpperCase(),
    path,
    body: JSON.stringify(data),
    label: rule.label(data),
    at: new Date().toISOString(),
  };
  if (!write(OUTBOX, [...outbox(), item])) {
    for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE)) localStorage.removeItem(k);
    if (!write(OUTBOX, [...outbox(), item])) throw new Error("Plus de place sur l'iPhone pour garder cette saisie.");
  }
  changed();
  return { ...rule.placeholder, queued: true };
}

export function dismissRejected(id: string): void {
  write(REJECTED, rejected().filter((r) => r.id !== id));
  changed();
}

let flushing: Promise<{ sent: number; left: number }> | null = null;

/** Send the queue in order. Stops at the first network failure; an entry the app refuses is set aside. */
export function flushOutbox(): Promise<{ sent: number; left: number }> {
  flushing ??= (async () => {
    let sent = 0;
    try {
      for (const item of outbox()) {
        let res: Response;
        try {
          res = await fetch(item.path, { method: item.method, headers: { "Content-Type": "application/json" }, body: item.body });
        } catch {
          setOffline(true);
          break;
        }
        if (res.status === 401) {
          window.dispatchEvent(new Event("rtf27-auth"));
          break; // the code must be entered again: everything waits
        }
        if (res.status >= 500) {
          if ([502, 503, 504].includes(res.status)) setOffline(true);
          break; // the Mac is starting or busy: retry later
        }
        if (!res.ok) {
          let error = "Refusée par l'app.";
          try {
            const d = (await res.json()).detail;
            if (typeof d === "string" && d) error = d;
          } catch {
            /* not json */
          }
          write(REJECTED, [...rejected(), { ...item, error }]);
        } else {
          sent += 1;
        }
        write(OUTBOX, outbox().filter((i) => i.id !== item.id));
        setOffline(false);
        changed();
      }
    } finally {
      flushing = null;
    }
    return { sent, left: outbox().length };
  })();
  return flushing;
}
