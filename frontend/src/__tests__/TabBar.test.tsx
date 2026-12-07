import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { TabBar } from "../components/TabBar";

const show = (sources: { state: string }[], program_update?: { pending: boolean; count: number }) => {
  const qc = new QueryClient();
  qc.setQueryData(["dashboard"], { sources, program_update });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><TabBar /></MemoryRouter>
    </QueryClientProvider>,
  );
};

afterEach(cleanup);

describe("tab bar", () => {
  it("shows an orange dot on Réglages when a source is late", () => {
    show([{ state: "ok" }, { state: "late" }]);
    expect(screen.getByLabelText("Réglages").querySelector(".tab-dot")).not.toBeNull();
    expect(screen.getByLabelText("Accueil").querySelector(".tab-dot")).toBeNull();
  });
  it("shows nothing when every source is fine", () => {
    show([{ state: "ok" }, { state: "never" }]);
    expect(document.querySelector(".tab-dot")).toBeNull();
  });
  it("shows a dot on Entraînement when the Liftosaur program needs an update", () => {
    show([{ state: "ok" }], { pending: true, count: 2 });
    expect(screen.getByLabelText("Entraînement").querySelector(".tab-dot")).not.toBeNull();
    expect(screen.getByLabelText("Réglages").querySelector(".tab-dot")).toBeNull();
  });
});
