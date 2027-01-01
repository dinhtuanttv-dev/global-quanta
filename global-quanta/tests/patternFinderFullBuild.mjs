import { build } from "vite";
import react from "@vitejs/plugin-react";
import assert from "node:assert/strict";
const outDir = process.argv[2];
assert.match(outDir, /^tests\/node_modules\/pf-app-\d+$/);
await build({
  configFile: false,
  envFile: false,
  plugins: [react()],
  logLevel: "error",
  define: { "import.meta.env.VITE_MARKET_API_BASE_URL": "window.location.origin" },
  build: { outDir, emptyOutDir: false, minify: false, reportCompressedSize: false },
});
console.log("Full app built", outDir);
