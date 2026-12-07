import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { OfflineBar } from "../components/OfflineBar";
import { ToastProvider } from "../components/Toast";
import { outbox } from "../offline";

const down = () => Promise.reject(new TypeError("Load failed"));
const mount = () => render(<QueryClientProvider client={new QueryClient()}><ToastProvider><OfflineBar /></ToastProvider></QueryClientProvider>);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("offline bar", () => {
  it("stays hidden while the Mac answers and nothing waits", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }));
    mount();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says what is kept on the phone, then sends it when the Mac is back", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.65, at: "2026-12-07T18:33" });
    mount();
    expect(await screen.findByText(/Mac injoignable/)).toBeTruthy();
    expect(screen.getByText(/1 saisie gardée sur l'iPhone/)).toBeTruthy();
    expect(screen.getByText("Pesée 62,65 kg")).toBeTruthy();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }));
    await act(async () => {
      await userEvent.setup().click(screen.getByRole("button", { name: "Réessayer" }));
    });
    expect(outbox()).toEqual([]);
    expect(await screen.findByText(/1 saisie envoyée au Mac/)).toBeTruthy();
    expect(screen.queryByText(/Mac injoignable/)).toBeNull();
  });

  it("shows an entry the app refused, until it is acknowledged", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({ detail: "Poids hors limites" }) }));
    mount();
    expect(await screen.findByText(/Poids hors limites/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Compris" }));
    expect(screen.queryByText(/Poids hors limites/)).toBeNull();
  });
});
