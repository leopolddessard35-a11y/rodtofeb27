// Détecte qu'une nouvelle version de l'app est servie (l'app en signet iPhone reste en mémoire
// des jours : sans ça, il faudrait la fermer à la main pour voir les mises à jour).
const BUNDLE = /\/assets\/index-[\w-]+\.js/;

export function bundleOf(html: string): string | null {
  return html.match(BUNDLE)?.[0] ?? null;
}

export function isStale(loaded: string | null, served: string | null): boolean {
  return !!loaded && !!served && loaded !== served;
}

export async function checkForUpdate(): Promise<boolean> {
  const loaded = bundleOf(document.documentElement.innerHTML);
  try {
    const res = await fetch("/", { cache: "no-store" });
    if (!res.ok) return false;
    return isStale(loaded, bundleOf(await res.text()));
  } catch {
    return false; // hors ligne ou Mac éteint : on ne fait rien
  }
}

export function watchForUpdates(reload: () => void = () => window.location.reload()): () => void {
  let busy = false;
  const check = async () => {
    if (busy || document.visibilityState !== "visible") return;
    busy = true;
    try {
      if (await checkForUpdate()) reload();
    } finally {
      busy = false;
    }
  };
  document.addEventListener("visibilitychange", check);
  window.addEventListener("pageshow", check);
  return () => {
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("pageshow", check);
  };
}
