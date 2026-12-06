import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
  const [skipped, setSkipped] = useState(false);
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
      {settings.data && !settings.data.onboarded && !skipped && <Onboarding onDone={() => setSkipped(true)} />}
    </main>
  );
}
