import { NavLink, useLocation } from "react-router-dom";
import { IconNutrition, IconSettings, IconToday, IconTraining } from "./Icons";

const TABS = [
  { to: "/", label: "Accueil", Icon: IconToday },
  { to: "/entrainement", label: "Entraînement", Icon: IconTraining },
  { to: "/nutrition", label: "Nutrition", Icon: IconNutrition },
  { to: "/reglages", label: "Réglages", Icon: IconSettings },
];

export function TabBar() {
  const { pathname } = useLocation();
  const found = TABS.findIndex((t) => t.to !== "/" && pathname.startsWith(t.to));
  const i = found === -1 ? 0 : found;
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {/* one dark pill that slides to the active tab */}
      <span className="tab-ind" aria-hidden style={{ transform: `translateX(calc(${i} * (100% + 4px)))` }} />
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} aria-label={label} title={label} className={({ isActive }) => (isActive ? "active" : "")}>
          {({ isActive }) => <Icon filled={isActive} />}
        </NavLink>
      ))}
    </nav>
  );
}
