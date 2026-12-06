export type ThemeChoice = "auto" | "light" | "dark";
const KEY = "roadtofeb27.theme";

const resolved = (choice: ThemeChoice) =>
  choice === "auto" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : choice;

export function getTheme(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : "auto";
}

export function applyTheme(choice: ThemeChoice = getTheme()) {
  const root = document.documentElement;
  if (choice === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", resolved(choice) === "light" ? "#eef1f8" : "#0a0f1f");
}

export function setTheme(choice: ThemeChoice) {
  if (choice === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  applyTheme(choice);
}

matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => applyTheme());
