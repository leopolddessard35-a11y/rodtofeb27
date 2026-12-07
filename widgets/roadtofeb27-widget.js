// RoadToFeb27 — widget d'écran d'accueil pour l'app Scriptable (gratuite, App Store).
// 1. Remplace l'adresse ci-dessous par celle de ton Mac (Réglages › Yazio dans l'app, sans la fin /api/…).
// 2. Ou laisse-la et mets l'adresse dans le « Parameter » du widget.
// Hors du Wi-Fi de la maison, le widget affiche les dernières valeurs reçues (avec l'heure).

const KEY = "__ACCESS_KEY__"; // filled in by the app when you copy the script
const MAC = (args.widgetParameter || "http://MON-MAC.local:8000").replace(/\/+$/, "");
const ORANGE = new Color("#f0662a");
const INK = Color.dynamic(new Color("#2a2522"), new Color("#f6efe9"));
const INK2 = Color.dynamic(new Color("#7a6c62"), new Color("#b9ab9f"));
const BG = Color.dynamic(new Color("#f4eee8"), new Color("#26211e"));

const fm = FileManager.local();
const cache = fm.joinPath(fm.documentsDirectory(), "roadtofeb27-widget.json");

async function load() {
  try {
    const r = new Request(`${MAC}/api/widget${KEY.startsWith("__") ? "" : `?key=${KEY}`}`);
    r.timeoutInterval = 6;
    const data = await r.loadJSON();
    fm.writeString(cache, JSON.stringify(data));
    return { data, live: true };
  } catch (e) {
    if (fm.fileExists(cache)) return { data: JSON.parse(fm.readString(cache)), live: false };
    return { data: null, live: false };
  }
}

const fmt = (n) => (n == null ? "—" : Math.round(n).toLocaleString("fr-FR"));

function text(stack, value, size, color = INK, weight = "regular") {
  const t = stack.addText(String(value));
  t.font = weight === "bold" ? Font.boldSystemFont(size) : weight === "medium" ? Font.mediumSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 2;
  t.minimumScaleFactor = 0.7;
  return t;
}

async function build() {
  const { data, live } = await load();
  const w = new ListWidget();
  w.backgroundColor = BG;
  w.setPadding(14, 14, 14, 14);
  w.url = MAC;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);

  if (!data) {
    text(w, "RoadToFeb27", 13, INK2, "medium");
    w.addSpacer(6);
    text(w, "Mac injoignable. Vérifie l'adresse et le Wi-Fi.", 13);
    return w;
  }
  const small = config.widgetFamily === "small" || !config.runsInWidget;
  text(w, "Road to Feb 27", 12, INK2, "medium");
  const top = w.addStack();
  top.bottomAlignContent();
  text(top, data.days_left, small ? 40 : 44, INK, "bold");
  top.addSpacer(4);
  text(top, "jours", 13, INK2);
  w.addSpacer(4);
  text(w, data.plan.short, 13, data.plan.kind === "done" ? new Color("#4d9a6a") : ORANGE, "medium");

  if (!small) {
    w.addSpacer(6);
    const row = w.addStack();
    text(row, `Semaine ${data.week.sessions}/${data.week.goal}`, 12, INK2);
    row.addSpacer();
    const k = data.kcal;
    text(row, k.today == null ? "kcal : pas encore" : k.gap > 150 ? `${fmt(k.today)} kcal · −${fmt(k.gap)}` : `${fmt(k.today)} kcal ✓`, 12, INK2);
  } else {
    w.addSpacer(2);
    text(w, `Semaine ${data.week.sessions}/${data.week.goal}`, 11, INK2);
  }
  w.addSpacer();
  if (!live) text(w, `hors ligne · ${data.updated.slice(11, 16)}`, 10, INK2);
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
