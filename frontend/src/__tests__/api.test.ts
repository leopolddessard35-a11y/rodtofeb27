import { afterEach, describe, expect, it, vi } from "vitest";
import { OFFLINE, api } from "../api";

const reply = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }));

afterEach(() => vi.unstubAllGlobals());

describe("api errors speak French and never say 'Load failed'", () => {
  it("a network failure becomes the offline message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Load failed")));
    await expect(api.settings()).rejects.toThrow(OFFLINE);
  });
  it("passes the server's explanation through", async () => {
    reply(422, { detail: "Je n'ai pas reconnu le résumé de Yazio." });
    await expect(api.dashboard()).rejects.toThrow("Je n'ai pas reconnu le résumé de Yazio.");
  });
  it("a validation list (not a string) becomes a generic sentence, not [object Object]", async () => {
    reply(422, { detail: [{ loc: ["body", "kcal"], msg: "field required" }] });
    await expect(api.dashboard()).rejects.toThrow("Donnée refusée par l'app. Vérifie la saisie.");
  });
  it("a 401 tells the app to show the code screen", async () => {
    const seen = vi.fn();
    window.addEventListener("rtf27-auth", seen);
    reply(401, { detail: "Code d'accès requis." });
    await expect(api.dashboard()).rejects.toThrow("Code d'accès requis.");
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener("rtf27-auth", seen);
  });
  it("a wrong code on the login form does not loop back to the code screen", async () => {
    const seen = vi.fn();
    window.addEventListener("rtf27-auth", seen);
    reply(401, { detail: "Ce n'est pas le bon code." });
    await expect(api.login("0000")).rejects.toThrow("Ce n'est pas le bon code.");
    expect(seen).not.toHaveBeenCalled();
    window.removeEventListener("rtf27-auth", seen);
  });
});
