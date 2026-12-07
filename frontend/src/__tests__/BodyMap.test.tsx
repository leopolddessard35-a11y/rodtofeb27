import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BodyMap } from "../components/BodyMap";
import type { MuscleFatigue } from "../fatigue";

const m = (muscle: string, fatigue: number): MuscleFatigue => ({
  muscle, label: muscle, fatigue, status: fatigue < 25 ? "ready" : fatigue < 55 ? "recovering" : "tired",
  ready_in_h: null, ready_at: null, last_trained: null, days: [],
});
const all = [m("pecs", 80), m("dos", 0), m("epaules", 30), m("bras", 60), m("abdos", 15)];

describe("BodyMap", () => {
  it("draws a front and a back view with every trained muscle", () => {
    const { container } = render(<BodyMap muscles={all} />);
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    for (const k of ["pecs", "dos", "epaules", "bras", "abdos"]) expect(container.querySelector(`[data-m="${k}"]`)).not.toBeNull();
    // chest only on the front, back muscles only on the back
    expect(container.querySelectorAll('svg')[0].querySelector('[data-m="dos"]')).toBeNull();
    expect(container.querySelectorAll('svg')[1].querySelector('[data-m="pecs"]')).toBeNull();
  });
  it("colours each muscle by its fatigue: the darker, the more worked", () => {
    const { container } = render(<BodyMap muscles={all} />);
    container.querySelectorAll('[data-m="pecs"]').forEach((e) => expect(e.getAttribute("class")).toContain("l4"));
    container.querySelectorAll('[data-m="dos"]').forEach((e) => expect(e.getAttribute("class")).toContain("l0"));
  });
  it("reports a tapped muscle", () => {
    const onSelect = vi.fn();
    const { container } = render(<BodyMap muscles={all} onSelect={onSelect} />);
    (container.querySelector('[data-m="bras"]') as SVGElement).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("bras");
  });
});
