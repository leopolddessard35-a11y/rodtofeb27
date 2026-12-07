import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "../clipboard";

afterEach(() => vi.unstubAllGlobals());

describe("copyText on plain http (iPhone → http://mac.local)", () => {
  it("falls back to a hidden textarea when navigator.clipboard is missing", () => {
    vi.stubGlobal("isSecureContext", false);
    document.execCommand = vi.fn().mockReturnValue(true);
    expect(copyText("http://mac.local:8000/api")).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull(); // cleaned up
  });
  it("reports failure instead of pretending", () => {
    vi.stubGlobal("isSecureContext", false);
    document.execCommand = vi.fn().mockImplementation(() => {
      throw new Error("denied");
    });
    expect(copyText("x")).toBe(false);
  });
  it("uses the real clipboard on a secure page", () => {
    vi.stubGlobal("isSecureContext", true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(copyText("abc")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
  });
});
