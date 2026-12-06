import { OFFLINE } from "../api";

/** Shown instead of endless skeletons when the Mac cannot be reached. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const msg = (error as Error)?.message;
  return (
    <div className="tile load-error" role="alert">
      <strong>{msg === OFFLINE ? "Mac injoignable" : "Chargement impossible"}</strong>
      <span className="muted">{msg === OFFLINE ? "Vérifie que le Mac est allumé, réveillé et sur le même Wi-Fi. Rien n'est perdu." : msg}</span>
      <button className="btn dark" onClick={onRetry}>Réessayer</button>
    </div>
  );
}
