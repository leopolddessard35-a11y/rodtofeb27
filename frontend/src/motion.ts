export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Props for recharts series: a short draw-in, off when the user asks for less motion. */
export const chartAnim = () =>
  reducedMotion() ? { isAnimationActive: false } : { isAnimationActive: true, animationDuration: 650, animationEasing: "ease-out" as const };
