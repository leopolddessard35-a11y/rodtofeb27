import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WeighInForm } from "../components/WeighIn";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("manual weigh-in", () => {
  it("accepts a comma and sends the weight with its time", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] });
    vi.stubGlobal("fetch", f);
    render(<QueryClientProvider client={new QueryClient()}><WeighInForm /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Poids (kg)"), "62,65");
    const when = screen.getByLabelText("Date et heure") as HTMLInputElement;
    await user.clear(when);
    await user.type(when, "2026-12-07T18:33");
    await user.click(screen.getByRole("button", { name: "Enregistrer la pesée" }));
    const post = f.mock.calls.find(([url, init]) => String(url).includes("/api/weighins") && init?.method === "POST");
    expect(post).toBeTruthy();
    expect(JSON.parse(post![1].body)).toEqual({ weight_kg: 62.65, at: "2026-12-07T18:33" });
  });
  it("refuses an unrealistic weight before sending", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] });
    vi.stubGlobal("fetch", f);
    render(<QueryClientProvider client={new QueryClient()}><WeighInForm /></QueryClientProvider>);
    await userEvent.setup().type(screen.getByLabelText("Poids (kg)"), "6,2");
    expect((screen.getByRole("button", { name: "Enregistrer la pesée" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
