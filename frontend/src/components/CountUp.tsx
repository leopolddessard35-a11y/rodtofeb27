import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "../motion";

/** Rolls a number up from 0 (first render) or from its previous value. */
export function CountUp({ value, format, ms = 700 }: { value: number | null | undefined; format: (n: number | null | undefined) => string; ms?: number }) {
  const [shown, setShown] = useState<number | null | undefined>(value == null || reducedMotion() ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (value == null || reducedMotion()) { setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(k < 1 ? a + (value - a) * e : value);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{format(shown)}</>;
}
