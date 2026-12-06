const LOCALE = "fr-FR";

export const MUSCLES = [
  { key: "pecs", label: "Pecs", color: "#f0662a" },
  { key: "dos", label: "Dos", color: "#f59a5f" },
  { key: "epaules", label: "Épaules", color: "#c9a88a" },
  { key: "bras", label: "Bras", color: "#8a7464" },
  { key: "abdos", label: "Abdos", color: "#7a6a60" },
] as const;

export const parseDay = (iso: string) => new Date(`${iso}T12:00:00`);

export const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  parseDay(iso).toLocaleDateString(LOCALE, opts);

export const fmtLongToday = (iso: string) =>
  parseDay(iso).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });

export const fmtNum = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : n.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtSigned = (n: number | null | undefined, digits = 2) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : "±"}${fmtNum(Math.abs(n), digits)}`;

export const isoToday = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const fmtSleep = (s: number | null | undefined) =>
  s == null ? "—" : `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;
