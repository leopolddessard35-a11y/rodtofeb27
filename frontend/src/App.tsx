import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { api } from "./api";
import { TabBar } from "./components/TabBar";
import { Nutrition } from "./pages/Nutrition";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";
import { Today } from "./pages/Today";
import { Training } from "./pages/Training";

export function App() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const [onboarding, setOnboarding] = useState(false);
  // Latch: stays open through its last step even once the goals are saved.
  useEffect(() => {
    if (settings.data && !settings.data.onboarded) setOnboarding(true);
  }, [settings.data?.onboarded]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="app">
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/entrainement" element={<Training />} />
        <Route path="/nutrition" element={<Nutrition />} />
        <Route path="/reglages" element={<Settings />} />
        <Route path="*" element={<Today />} />
      </Routes>
      <TabBar />
      {onboarding && <Onboarding onDone={() => setOnboarding(false)} />}
    </main>
  );
}
