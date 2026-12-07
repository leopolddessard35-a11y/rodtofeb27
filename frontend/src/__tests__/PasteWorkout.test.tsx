import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasteWorkout } from "../components/PasteWorkout";

const setup = () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <PasteWorkout />
    </QueryClientProvider>,
  );
  return userEvent.setup();
};
const reply = (status: number, body: unknown) => {
  const f = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
  vi.stubGlobal("fetch", f);
  return f;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("paste a Liftosaur workout", () => {
  it("sends the pasted text and says what was added", async () => {
    const user = setup();
    const f = reply(200, { workouts_added: 1, workouts_skipped: 0, sets_added: 20, lower_body_exercises: [], already_imported: false });
    const btn = screen.getByRole("button", { name: "Importer" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    await user.type(screen.getByLabelText("Texte de la séance"), "2026-12-07 17:16:12 +01:00 / exercises: {{");
    await user.click(btn);
    expect(await screen.findByText(/1 séance ajoutée · 20 séries/)).toBeTruthy();
    const [url, init] = f.mock.calls[0];
    expect(url).toContain("/api/import/liftosaur-text");
    expect(JSON.parse(init.body).text).toContain("2026-12-07");
  });
  it("tells when the workout was already there", async () => {
    const user = setup();
    reply(200, { workouts_added: 0, workouts_skipped: 1, sets_added: 0, lower_body_exercises: [], already_imported: false });
    await user.type(screen.getByLabelText("Texte de la séance"), "x");
    await user.click(screen.getByRole("button", { name: "Importer" }));
    expect(await screen.findByText(/Déjà importée/)).toBeTruthy();
  });
});
