import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ToastProvider, notifyError } from "./components/Toast";
import "./styles.css";
import { applyTheme } from "./theme";

applyTheme();

// Keeps the app's pages on the phone so it opens even when the Mac is unreachable (https or localhost only).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => undefined));
}

const client = new QueryClient({
  // Every action says when it failed, unless the screen shows the error itself.
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      if (!mutation.options.onError) notifyError((err as Error).message);
    },
  }),
  defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 30_000, retry: 1 } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
