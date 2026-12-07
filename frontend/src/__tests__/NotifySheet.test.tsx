import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotifySheet } from "../details/NotifySheet";
import { ToastProvider } from "../components/Toast";

const CFG = { channel: "none", gmail_user: "", gmail_to: "", ntfy_topic: "rtf27-abc123", events: { session: true, program: true, weighin: false, backup: true }, has_password: false, last_error: null, last_sent: null };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("notifications settings", () => {
  it("sets up Gmail with an app password, which is never shown back", async () => {
    const f = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => ({
      ok: true, status: 200,
      json: async () => (init?.method === "PUT" ? { ...CFG, channel: "gmail", gmail_user: "moi@gmail.com", has_password: true } : CFG),
    }));
    vi.stubGlobal("fetch", f);
    render(<QueryClientProvider client={new QueryClient()}><ToastProvider><NotifySheet onClose={() => {}} /></ToastProvider></QueryClientProvider>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Gmail" }));
    await user.type(screen.getByLabelText("Adresse Gmail"), "moi@gmail.com");
    await user.type(screen.getByLabelText("Mot de passe d'application"), "abcd efgh ijkl mnop");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    const put = f.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(put![1].body)).toMatchObject({ channel: "gmail", gmail_user: "moi@gmail.com", gmail_password: "abcd efgh ijkl mnop" });
    expect((screen.getByLabelText("Mot de passe d'application") as HTMLInputElement).value).toBe("");
  });

  it("offers the weekly backup mail with Gmail only", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ...CFG, channel: "ntfy" }) }));
    render(<QueryClientProvider client={new QueryClient()}><ToastProvider><NotifySheet onClose={() => {}} /></ToastProvider></QueryClientProvider>);
    expect(await screen.findByRole("switch", { name: "Séance importée" })).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Sauvegarde par mail" })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Gmail" }));
    expect(screen.getByRole("switch", { name: "Sauvegarde par mail" })).toBeTruthy();
  });
});
