import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { CHANGED, dismissRejected, flushOutbox, offlineSince, outbox, recallGet, rejected, setOffline } from "../offline";
import { useToast } from "./Toast";

const RETRY_MS = 30_000;

function since(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return today ? `de ${time}` : `du ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${time}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Mac unreachable: say so, list what waits on the phone, and send it as soon as the Mac answers. */
export function OfflineBar() {
  const qc = useQueryClient();
  const toast = useToast();
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const flush = useCallback(async () => {
    if (!outbox().length) return;
    const { sent } = await flushOutbox();
    if (sent) {
      qc.invalidateQueries();
      toast({ text: `${plural(sent, "saisie")} ${sent > 1 ? "envoyées" : "envoyée"} au Mac ✓` });
    }
    refresh();
  }, [qc, toast]);

  const retry = async () => {
    if (outbox().length) return flush();
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        setOffline(false);
        qc.invalidateQueries();
      }
    } catch {
      toast({ text: "Toujours injoignable. Le Mac est-il réveillé ?" });
    }
  };

  useEffect(() => {
    void flush();
    const onVisible = () => document.visibilityState === "visible" && void flush();
    window.addEventListener(CHANGED, refresh);
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => outbox().length && void flush(), RETRY_MS);
    return () => {
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [flush]);

  const off = offlineSince();
  const waiting = outbox();
  const refused = rejected();
  if (!off && !waiting.length && !refused.length) return null;
  const kept = recallGet("/api/dashboard");

  return (
    <div className="offline-bar" role="status">
      {(off || waiting.length > 0) && (
        <div className="offline-row">
          <span className="grow">
            <strong>{off ? "Mac injoignable" : "Envoi en attente"}</strong>
            {off && kept && <span className="muted"> · données {since(kept.at)}</span>}
            {waiting.length > 0 && (
              <span className="muted offline-wait">{plural(waiting.length, "saisie")} {waiting.length > 1 ? "gardées" : "gardée"} sur l'iPhone, {waiting.length > 1 ? "envoyées" : "envoyée"} dès qu'il répond</span>
            )}
          </span>
          <button className="btn small" onClick={() => void retry()}>Réessayer</button>
        </div>
      )}
      {waiting.length > 0 && (
        <ul className="offline-list">
          {waiting.map((i) => <li key={i.id}>{i.label}</li>)}
        </ul>
      )}
      {refused.map((r) => (
        <div className="offline-row" key={r.id}>
          <span className="grow"><strong>Non enregistrée : {r.label}</strong><span className="muted"> · {r.error} Saisis-la à nouveau.</span></span>
          <button className="btn small ghost" onClick={() => dismissRejected(r.id)}>Compris</button>
        </div>
      ))}
    </div>
  );
}
