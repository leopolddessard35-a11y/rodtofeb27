import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccessPanel } from "../details/Access";
import { ToastProvider } from "../components/Toast";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serve(status: object) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => ({
    ok: true, status: 200,
    json: async () => (url.includes("/status") ? status : { key: "k" }),
  })));
  render(<QueryClientProvider client={new QueryClient()}><ToastProvider><AccessPanel /></ToastProvider></QueryClientProvider>);
}

describe("access code on the cloud server", () => {
  it("asks for 6 digits and never offers to remove the code", async () => {
    serve({ protected: true, authenticated: true, local: false, server: true });
    expect(await screen.findByPlaceholderText("6 à 8 chiffres")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retirer le code" })).toBeNull();
    expect(screen.getAllByText(/sur le serveur/i).length).toBeGreaterThan(0);
  });

  it("keeps the Mac wording at home", async () => {
    serve({ protected: true, authenticated: true, local: false, server: false });
    expect(await screen.findByRole("button", { name: "Retirer le code" })).toBeTruthy();
    expect(screen.getByPlaceholderText("4 à 8 chiffres")).toBeTruthy();
  });
});
