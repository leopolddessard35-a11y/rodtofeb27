import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Login } from "../components/Login";

const setup = (onDone = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <Login onDone={onDone} />
    </QueryClientProvider>,
  );
  return { onDone, user: userEvent.setup() };
};
const reply = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }));

afterEach(() => {
  cleanup(); // vitest has no globals here, so Testing Library cannot clean up by itself
  vi.unstubAllGlobals();
});

describe("access code screen", () => {
  it("only digits, and Entrer waits for at least 4", async () => {
    const { user } = setup();
    const field = screen.getByLabelText("Code") as HTMLInputElement;
    const enter = screen.getByRole("button", { name: "Entrer" });
    await user.type(field, "12a3");
    expect(field.value).toBe("123");
    expect((enter as HTMLButtonElement).disabled).toBe(true);
    await user.type(field, "4");
    expect((enter as HTMLButtonElement).disabled).toBe(false);
  });
  it("a wrong code gets a kind message and an empty field to try again", async () => {
    reply(401, { detail: "Ce n'est pas le bon code." });
    const { user, onDone } = setup();
    await user.type(screen.getByLabelText("Code"), "1111");
    await user.click(screen.getByRole("button", { name: "Entrer" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Ce n'est pas le bon code.");
    expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("");
    expect(onDone).not.toHaveBeenCalled();
  });
  it("the right code lets the app in", async () => {
    reply(200, { ok: true });
    const { user, onDone } = setup();
    await user.type(screen.getByLabelText("Code"), "482913{Enter}");
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });
});
