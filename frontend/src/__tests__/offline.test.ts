import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OFFLINE, api, isQueued } from "../api";
import { flushOutbox, offlineSince, outbox, rejected, dismissRejected } from "../offline";

const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
const down = () => Promise.reject(new TypeError("Load failed"));

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("when the Mac cannot be reached", () => {
  it("shows the last data received instead of an empty screen", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ weight: 62.6 })));
    await api.dashboard();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    expect(await api.dashboard()).toEqual({ weight: 62.6 });
    expect(offlineSince()).not.toBeNull();
  });

  it("still says the Mac is unreachable when nothing was ever loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await expect(api.weighins()).rejects.toThrow(OFFLINE);
  });

  it("keeps a weigh-in on the phone, with the time it was entered", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    const r = await api.addWeighin({ weight_kg: 62.65, at: "2026-12-07T18:33" });
    expect(isQueued(r)).toBe(true);
    const [item] = outbox();
    expect(item.path).toBe("/api/weighins");
    expect(JSON.parse(item.body!)).toEqual({ weight_kg: 62.65, at: "2026-12-07T18:33" });
    expect(item.label).toBe("Pesée 62,65 kg");
  });

  it("dates a session logged offline on the day it was done, not the day it is sent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 7, 19, 0));
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.logCompensation({ preset_id: "renfo20" });
    await api.rescue("mini");
    expect(outbox().map((i) => JSON.parse(i.body!).date)).toEqual(["2026-12-07", "2026-12-07"]);
    vi.useRealTimers();
  });

  it("treats Tailscale's 502 (app stopped on the Mac) like an unreachable Mac", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => ({}) }));
    expect(isQueued(await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" }))).toBe(true);
  });

  it("refuses actions that need the Mac right away", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await expect(api.garminSync()).rejects.toThrow(OFFLINE);
    expect(outbox()).toEqual([]);
  });
});

describe("when the Mac answers again", () => {
  it("sends what was kept, in order, and empties the queue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" });
    await api.importLiftosaurText("2026-12-07 17:16:12 +01:00 / ...");
    const f = vi.fn().mockResolvedValue(ok({}));
    vi.stubGlobal("fetch", f);
    expect(await flushOutbox()).toEqual({ sent: 2, left: 0 });
    expect(f.mock.calls.map(([p]) => p)).toEqual(["/api/weighins", "/api/import/liftosaur-text"]);
    expect(outbox()).toEqual([]);
    expect(offlineSince()).toBeNull();
  });

  it("keeps the rest if the connection drops halfway", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" });
    await api.addWeighin({ weight_kg: 62.7, at: "2026-12-08T07:10" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({})).mockImplementation(down));
    expect(await flushOutbox()).toEqual({ sent: 1, left: 1 });
    expect(outbox()[0].label).toBe("Pesée 62,7 kg");
  });

  it("sets aside an entry the app refuses, so it is never lost silently", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({ detail: "Poids hors limites" }) }));
    expect(await flushOutbox()).toEqual({ sent: 0, left: 0 });
    const [r] = rejected();
    expect(r.label).toBe("Pesée 62,6 kg");
    expect(r.error).toBe("Poids hors limites");
    dismissRejected(r.id);
    expect(rejected()).toEqual([]);
  });

  it("waits for the code when the session expired, without dropping anything", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(down));
    await api.addWeighin({ weight_kg: 62.6, at: "2026-12-07T07:10" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    expect(await flushOutbox()).toEqual({ sent: 0, left: 1 });
    expect(rejected()).toEqual([]);
  });
});
