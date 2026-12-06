type P = { filled?: boolean };
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const IconToday = ({ filled }: P) => (
  <svg {...base} aria-hidden>
    <circle cx="12" cy="12" r="8.5" fill={filled ? "currentColor" : "none"} opacity={filled ? 0.18 : 1} />
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const IconTraining = ({ filled }: P) => (
  <svg {...base} aria-hidden>
    <rect x="2.5" y="9" width="3" height="6" rx="1" fill={filled ? "currentColor" : "none"} />
    <rect x="18.5" y="9" width="3" height="6" rx="1" fill={filled ? "currentColor" : "none"} />
    <rect x="5.5" y="6.5" width="3" height="11" rx="1" fill={filled ? "currentColor" : "none"} />
    <rect x="15.5" y="6.5" width="3" height="11" rx="1" fill={filled ? "currentColor" : "none"} />
    <path d="M8.5 12h7" />
  </svg>
);
export const IconNutrition = ({ filled }: P) => (
  <svg {...base} aria-hidden>
    <path d="M12 7c-1.5-2.5-6.5-2.5-7 2.5-.4 4.2 2.6 10 5 10 1 0 1.4-.5 2-.5s1 .5 2 .5c2.4 0 5.4-5.8 5-10-.5-5-5.5-5-7-2.5Z" fill={filled ? "currentColor" : "none"} fillOpacity={0.18} />
    <path d="M12 7c0-2 1-3.5 3-4" />
  </svg>
);
export const IconSettings = ({ filled }: P) => (
  <svg {...base} aria-hidden>
    <circle cx="12" cy="12" r="3" fill={filled ? "currentColor" : "none"} />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
);
