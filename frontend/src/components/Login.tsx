import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";

/** Shown instead of the app on a device that has not entered the code yet. */
export function Login({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const login = useMutation({
    mutationFn: () => api.login(code),
    onSuccess: () => {
      qc.invalidateQueries();
      onDone();
    },
    onError: () => setCode(""),
  });
  return (
    <main className="app login">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length >= 4) login.mutate();
        }}
      >
        <div className="eyebrow">RoadToFeb27</div>
        <h1>Code d'accès</h1>
        <p className="prose muted">Une seule fois sur cet appareil.</p>
        <div className="field">
          <label htmlFor="access-code">Code</label>
          <input
            id="access-code" type="password" inputMode="numeric" autoComplete="current-password" autoFocus
            maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            aria-describedby={login.isError ? "access-error" : undefined}
          />
        </div>
        {login.isError && <p id="access-error" role="alert" className="prose">{(login.error as Error).message}</p>}
        <button className="btn primary block" type="submit" disabled={code.length < 4 || login.isPending}>Entrer</button>
      </form>
    </main>
  );
}
