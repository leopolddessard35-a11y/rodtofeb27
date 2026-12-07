import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Plugin } from "vite";

// Writes dist/sw.js with the list of this build's files, so the phone keeps exactly the right ones.
function serviceWorker(): Plugin {
  return {
    name: "rtf27-sw",
    apply: "build",
    generateBundle(_opts, bundle) {
      const assets = Object.keys(bundle).filter((f) => f.startsWith("assets/")).sort().map((f) => `/${f}`);
      const build = createHash("sha1").update(assets.join()).digest("hex").slice(0, 10);
      const source = readFileSync(new URL("./sw.template.js", import.meta.url), "utf8")
        .replace("__BUILD__", build)
        .replace("__ASSETS__", JSON.stringify(assets));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

// Numéro de version incrémental (fichier VERSION à la racine du dépôt), figé dans l'app au build.
const version = Number(readFileSync(new URL("../VERSION", import.meta.url), "utf8").trim()) || 0;

export default defineConfig({
  plugins: [react(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      // Libraries that almost never change live in their own files: after an app update the phone
      // only downloads the (small) app chunk again, the rest stays in its cache.
      output: { manualChunks: { react: ["react", "react-dom", "react-router-dom", "@tanstack/react-query"], charts: ["recharts"] } },
    },
  },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"], restoreMocks: true },
  server: { host: "0.0.0.0", proxy: { "/api": "http://127.0.0.1:8000" } },
});
