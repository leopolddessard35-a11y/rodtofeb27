import { describe, expect, it } from "vitest";
import { scanMessage, type ScanResult } from "../scanMessage";

const base: ScanResult = { files: 0, workouts_added: 0, seen: 0, known: 0, waiting_icloud: 0, unreadable: 0, problems: [], latest_workout: null, inbox_ready: true };

describe("scanMessage", () => {
  it("celebrates new sessions", () => expect(scanMessage({ ...base, files: 1, seen: 1, workouts_added: 2 })).toContain("2 séance(s) ajoutée(s)"));
  it("explains an iCloud download in progress", () => expect(scanMessage({ ...base, waiting_icloud: 1 })).toContain("iCloud"));
  it("distinguishes a known file from a missing one", () => {
    expect(scanMessage({ ...base, seen: 1, known: 1, latest_workout: "2026-12-05" })).toContain("déjà importé");
    expect(scanMessage({ ...base, seen: 1, known: 1, latest_workout: "2026-12-05" })).toContain("5 décembre");
    expect(scanMessage(base)).toContain("ne voit aucun fichier");
  });
  it("explains a macOS permission refusal", () => expect(scanMessage({ ...base, unreadable: 1 })).toContain("disk-access"));
  it("shows why a visible file cannot be used", () => expect(scanMessage({ ...base, problems: ["x.json : lecture impossible (Operation timed out)"] })).toContain("Operation timed out"));
  it("flags a missing iCloud folder", () => expect(scanMessage({ ...base, inbox_ready: false })).toContain("ne trouve pas le dossier"));
});
