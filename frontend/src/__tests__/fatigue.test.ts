import { describe, expect, it } from "vitest";
import { readyIn, statusText } from "../fatigue";

describe("fatigue wording", () => {
  it("says a muscle is ready, with no time", () => {
    expect(statusText({ status: "ready", ready_in_h: null })).toBe("Prêt");
  });
  it("gives hours under a day, days and hours above", () => {
    expect(readyIn(14)).toBe("14 h");
    expect(readyIn(24)).toBe("1 j");
    expect(readyIn(52)).toBe("2 j 4 h");
  });
  it("combines status and time, kindly", () => {
    expect(statusText({ status: "recovering", ready_in_h: 9 })).toBe("Récupère · prêt dans 9 h");
    expect(statusText({ status: "tired", ready_in_h: 30 })).toBe("Sollicité · prêt dans 1 j 6 h");
  });
});
