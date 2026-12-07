import { useCallback, useEffect, useRef, useState } from "react";
import { reducedMotion } from "../motion";

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const CLOSE_MS = 220;
const DISMISS_PX = 110;

export function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);

  // Slide out first, then tell the parent: closing never feels like a cut.
  const dismiss = useCallback(() => {
    if (closing) return;
    if (reducedMotion()) return onClose();
    setClosing(true);
    setTimeout(onClose, CLOSE_MS);
  }, [closing, onClose]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [dismiss]);

  // Pull the sheet down by its top strip (grabber + title) to dismiss it.
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    start.current = { y: e.clientY, t: e.timeStamp };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (start.current) setDrag(Math.max(0, e.clientY - start.current.y));
  };
  const up = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    const fast = dy / Math.max(1, e.timeStamp - start.current.t) > 0.6;
    start.current = null;
    if (dy > DISMISS_PX || (fast && dy > 30)) dismiss();
    setDrag(0);
  };

  return (
    <>
      <div className={`backdrop ${closing ? "out" : ""}`} onClick={dismiss} />
      <div
        className={`sheet ${closing ? "out" : ""} ${drag ? "dragging" : ""}`}
        role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}
        style={drag ? { translate: `0 ${drag}px` } : undefined}
      >
        <div className="sheet-top" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="grabber" />
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="round" onClick={dismiss} aria-label="Fermer">✕</button>
          </div>
        </div>
        {children}
      </div>
    </>
  );
}
