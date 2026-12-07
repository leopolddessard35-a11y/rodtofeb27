import { describe, expect, it } from "vitest";
import { fmtNum, fmtSigned } from "../format";

describe("format", () => {
  it("writes French numbers with a space for thousands", () => {
    expect(fmtNum(2548).replace(/\s/g, " ")).toBe("2 548");
    expect(fmtNum(64.25, 1).replace(/\s/g, " ")).toBe("64,3");
  });
  it("shows a dash when a value is missing, never 0", () => {
    expect(fmtNum(null)).toBe("—");
    expect(fmtNum(undefined)).toBe("—");
    expect(fmtSigned(null)).toBe("—");
  });
  it("signs changes with a real minus", () => {
    expect(fmtSigned(0.3)).toBe("+0,30");
    expect(fmtSigned(-0.3)).toBe("−0,30");
    expect(fmtSigned(0)).toBe("±0,00");
  });
});
