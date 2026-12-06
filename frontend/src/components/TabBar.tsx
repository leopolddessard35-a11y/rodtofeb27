import { NavLink } from "react-router-dom";
import { IconNutrition, IconSettings, IconToday, IconTraining } from "./Icons";

const TABS = [
  { to: "/", label: "Aujourd'hui", Icon: IconToday },
  { to: "/entrainement", label: "Entraînement", Icon: IconTraining },
  { to: "/nutrition", label: "Nutrition", Icon: IconNutrition },
  { to: "/reglages", label: "Réglages", Icon: IconSettings },
];

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>
          {({ isActive }) => (
            <>
              <Icon filled={isActive} />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
