import { describe, expect, it } from "vitest";
import { displacementMap, refractionSupported } from "../glass";

const px = (m: Uint8ClampedArray, w: number, x: number, y: number) => [m[(y * w + x) * 4], m[(y * w + x) * 4 + 1], m[(y * w + x) * 4 + 2], m[(y * w + x) * 4 + 3]];

describe("displacementMap", () => {
  const W = 120, H = 80, R = 24, B = 20;
  const m = displacementMap(W, H, R, B);

  it("is neutral in the flat middle and opaque everywhere", () => {
    expect(px(m, W, 60, 40)).toEqual([128, 128, 128, 255]);
  });
  it("pushes the sample point inward from each edge", () => {
    expect(px(m, W, 1, 40)[0]).toBeGreaterThan(160);   // left edge: sample from the right
    expect(px(m, W, W - 2, 40)[0]).toBeLessThan(96);   // right edge: sample from the left
    expect(px(m, W, 60, 1)[1]).toBeGreaterThan(160);   // top edge: sample from below
    expect(px(m, W, 60, H - 2)[1]).toBeLessThan(96);   // bottom edge: sample from above
  });
  it("bends the corners both ways and fades towards the inside", () => {
    const [r, g] = px(m, W, 5, 5);
    expect(r).toBeGreaterThan(140);
    expect(g).toBeGreaterThan(140);
    expect(px(m, W, 1, 40)[0]).toBeGreaterThan(px(m, W, 12, 40)[0]);
  });
});

describe("refractionSupported", () => {
  it("is only for Chromium engines (Safari ignores url() in backdrop-filter)", () => {
    expect(refractionSupported("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15")).toBe(false);
    expect(refractionSupported("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/120 Mobile Safari/604.1")).toBe(false);
    expect(refractionSupported("Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/120.0 Safari/537.36")).toBe(true);
  });
});
