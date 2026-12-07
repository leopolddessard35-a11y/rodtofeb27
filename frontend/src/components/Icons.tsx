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

/* Small line icons used inline, in the same style as the tab bar. They take the colour and size of the text around them. */
const ICONS: Record<string, JSX.Element> = {
  bolt: <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8Z" />,
  sprout: (
    <>
      <path d="M12 21v-8" />
      <path d="M12 13c0-4 3-6.5 7-6.5 0 4-2.5 6.5-7 6.5Z" />
      <path d="M12 16c0-3-2.2-5-5.5-5 0 3 2 5 5.5 5Z" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
      <path d="M16 6h3v1.5A3.5 3.5 0 0 1 15.5 11M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11" />
      <path d="M12 13v4M8.5 20h7M10 17h4" />
    </>
  ),
  bulb: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </>
  ),
  fork: (
    <>
      <path d="M6 3v6a3 3 0 0 0 6 0V3M9 3v18" />
      <path d="M18 21V3c-2.5 1.5-3 5-3 8h3" />
    </>
  ),
  scale: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M8.5 9.5a5 5 0 0 1 7 0M12 12.5l1.6-2.1" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="3" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  flame: <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.2 2 2.5C11 8.5 11 5.5 12 3Z" />,
  loops: (
    <>
      <circle cx="8.5" cy="12" r="5" />
      <circle cx="15.5" cy="12" r="5" />
    </>
  ),
  dumbbell: (
    <>
      <rect x="2.5" y="9" width="3" height="6" rx="1" />
      <rect x="18.5" y="9" width="3" height="6" rx="1" />
      <rect x="5.5" y="6.5" width="3" height="11" rx="1" />
      <rect x="15.5" y="6.5" width="3" height="11" rx="1" />
      <path d="M8.5 12h7" />
    </>
  ),
};

/** `<Icon name="bolt" />` : a line icon that follows the surrounding text (size and colour). Unknown names draw nothing. */
export function Icon({ name }: { name: string }) {
  const body = ICONS[name];
  if (!body) return null;
  return (
    <svg {...base} className="icon" aria-hidden focusable="false">
      {body}
    </svg>
  );
}
