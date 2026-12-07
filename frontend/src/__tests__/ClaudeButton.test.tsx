import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeButton } from "../components/ClaudeButton";
import { ToastProvider } from "../components/Toast";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("send a session to Claude", () => {
  it("copies the prepared message and opens the dedicated project", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: "# Séance du lundi" }) }));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const open = vi.fn();
    vi.stubGlobal("open", open);
    localStorage.setItem("rtf27-claude-url", "https://claude.ai/project/abc");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider><ClaudeButton workoutId={7} /></ToastProvider>
      </QueryClientProvider>,
    );
    const btn = await screen.findByRole("button", { name: "Envoyer à Claude" });
    await vi.waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn); // userEvent would swap the clipboard for its own
    expect(writeText).toHaveBeenCalledWith("# Séance du lundi");
    expect(open).toHaveBeenCalledWith("https://claude.ai/project/abc", "_blank");
  });
});
