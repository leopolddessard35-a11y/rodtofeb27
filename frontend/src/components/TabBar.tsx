import { useQuery } from "@tanstack/react-query";
import { NavLink, useLocation } from "react-router-dom";
import { api } from "../api";
import { IconNutrition, IconSettings, IconToday, IconTraining } from "./Icons";

const TABS = [
  { to: "/", label: "Accueil", Icon: IconToday },
  { to: "/entrainement", label: "Entraînement", Icon: IconTraining },
  { to: "/nutrition", label: "Nutrition", Icon: IconNutrition },
  { to: "/reglages", label: "Réglages", Icon: IconSettings },
];

export function TabBar() {
  const { pathname } = useLocation();
  // Pastille orange sur Réglages quand une connexion (Garmin, Liftosaur, Yazio, sauvegarde) se tait.
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const late = !!dash.data?.sources?.some((x) => x.state === "late");
  // … et sur Entraînement quand le programme Liftosaur a de nouvelles cibles à recopier.
  const programDue = !!dash.data?.program_update?.pending;
  const found = TABS.findIndex((t) => t.to !== "/" && pathname.startsWith(t.to));
  const i = found === -1 ? 0 : found;
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {/* one dark pill that slides to the active tab */}
      <div className="side-brand" aria-hidden><img src="/icon.svg" alt="" width="34" height="34" /><span>RoadToFeb27</span></div>
      <span className="tab-ind" aria-hidden style={{ transform: `translateX(calc(${i} * (100% + 4px)))` }} />
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} aria-label={label} title={label} className={({ isActive }) => (isActive ? "active" : "")}>
          {({ isActive }) => (
            <>
              <Icon filled={isActive} />
              <span className="tab-label">{label}</span>
              {to === "/reglages" && late && <span className="tab-dot" aria-label="Une connexion est à vérifier" />}
              {to === "/entrainement" && programDue && <span className="tab-dot" aria-label="Programme Liftosaur à mettre à jour" />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
