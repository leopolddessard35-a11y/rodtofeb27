import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { api } from "./api";
import { Login } from "./components/Login";
import { OfflineBar } from "./components/OfflineBar";
import { watchForUpdates } from "./freshness";
import { TabBar } from "./components/TabBar";
import { Nutrition } from "./pages/Nutrition";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";
import { Today } from "./pages/Today";
import { Training } from "./pages/Training";

export function App() {
  const qc = useQueryClient();
  const auth = useQuery({ queryKey: ["auth"], queryFn: api.authStatus, retry: false });
  useEffect(() => {
    const again = () => qc.invalidateQueries({ queryKey: ["auth"] });
    window.addEventListener("rtf27-auth", again);
    return () => window.removeEventListener("rtf27-auth", again);
  }, [qc]);
  useEffect(() => watchForUpdates(), []);
  const locked = !!auth.data && auth.data.protected && !auth.data.authenticated;
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings, enabled: !locked && !auth.isLoading });
  const [onboarding, setOnboarding] = useState(false);
  // Latch: stays open through its last step even once the goals are saved.
  useEffect(() => {
    if (settings.data && !settings.data.onboarded) setOnboarding(true);
  }, [settings.data?.onboarded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (auth.isLoading) return null;
  if (locked) return <Login onDone={() => auth.refetch()} />;
  return (
    <main className="app">
      <OfflineBar />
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
