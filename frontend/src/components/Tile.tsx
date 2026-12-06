interface Props {
  label: string;
  onOpen?: () => void;
  dark?: boolean;
  className?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}

/** A widget tile. Tapping it opens the detail view. */
export function Tile({ label, onOpen, dark, className = "", badge, children }: Props) {
  const cls = `tile ${dark ? "dark" : ""} ${className}`;
  const top = (
    <div className="top">
      <span className="label">{label}</span>
      {badge ?? (onOpen && <span className="go" aria-hidden>↗</span>)}
    </div>
  );
  return onOpen ? (
    <button className={cls} onClick={onOpen}>
      {top}
      {children}
      <span className="sr-only"> · voir le détail</span>
    </button>
  ) : (
    <section className={cls}>
      {top}
      {children}
    </section>
  );
}
