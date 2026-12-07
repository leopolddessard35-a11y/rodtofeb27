import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { copyText } from "../clipboard";
import { useToast } from "./Toast";

export const CLAUDE_URL_KEY = "rtf27-claude-url";
export const claudeUrl = () => localStorage.getItem(CLAUDE_URL_KEY) || "https://claude.ai/new";

/** Copies a session's ready-made message, then opens the dedicated Claude project to paste it. */
export function ClaudeButton({ workoutId, small = true }: { workoutId: number; small?: boolean }) {
  const toast = useToast();
  // fetched ahead: the copy must happen synchronously inside the tap (iPhone)
  const brief = useQuery({ queryKey: ["claude-brief", workoutId], queryFn: () => api.claudeBrief(workoutId) });
  const send = () => {
    if (!brief.data) return;
    const ok = copyText(brief.data.text);
    toast({ text: ok ? "Séance copiée · colle-la dans Claude" : "Copie impossible, réessaie" });
    if (ok) window.open(claudeUrl(), "_blank");
  };
  return (
    <button type="button" className={`btn ${small ? "small" : ""} ghost`} onClick={send} disabled={!brief.data}>
      Envoyer à Claude
    </button>
  );
}
