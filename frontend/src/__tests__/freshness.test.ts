import { describe, expect, it } from "vitest";
import { bundleOf, isStale } from "../freshness";

describe("freshness", () => {
  it("extrait le bundle principal", () => {
    expect(bundleOf('<script src="/assets/index-D3fd8h8t.js"></script>')).toBe("/assets/index-D3fd8h8t.js");
    expect(bundleOf("<html></html>")).toBeNull();
  });
  it("signale seulement un vrai changement", () => {
    expect(isStale("/assets/index-a.js", "/assets/index-b.js")).toBe(true);
    expect(isStale("/assets/index-a.js", "/assets/index-a.js")).toBe(false);
    expect(isStale(null, "/assets/index-b.js")).toBe(false);
    expect(isStale("/assets/index-a.js", null)).toBe(false);
  });
});
