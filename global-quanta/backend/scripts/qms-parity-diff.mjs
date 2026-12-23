// Chỉ ra CHỖ khác giữa Project A (production) và bản chạy trên Gateway cho một đường dẫn. Dùng:
//   railway run … -- node backend/scripts/qms-parity-diff.mjs "/api/ohlcv?ticker=FPT&range=3mo&limit=30"
import express from "express";
import { createQmsRoutes } from "../src/routes/qmsRoutes.js";
const GW = "https://gateway-production-1da0.up.railway.app";
process.env.MARKET_GATEWAY_URL = GW; process.env.COTUC_STORE_URL = GW;
if (!process.env.CRON_SECRET && process.env.PROJECT_A_CRON_SECRET) process.env.CRON_SECRET = process.env.PROJECT_A_CRON_SECRET;
const p = process.env.QP ? "/" + process.env.QP : process.argv[2];
const { routes } = await import("../src/market/vendor/qmsRoutes.mjs");
const app = express();
app.use("/api", createQmsRoutes({ gate: () => null, load: async () => ({ routes }) }));
const s = app.listen(0);
const [a, g] = await Promise.all([
  fetch("https://tuan-quant-scanner-psi.vercel.app" + p).then((r) => r.json()),
  fetch(`http://127.0.0.1:${s.address().port}${p}`).then((r) => r.json()),
]);
s.close();
const diffs = [];
(function walk(x, y, path) {
  if (diffs.length >= 12) return;
  if (typeof x !== typeof y || (x === null) !== (y === null)) return void diffs.push(`${path}: ${JSON.stringify(x)?.slice(0, 60)} ≠ ${JSON.stringify(y)?.slice(0, 60)}`);
  if (Array.isArray(x)) { if (x.length !== y.length) diffs.push(`${path}.length: ${x.length} ≠ ${y.length}`); for (let i = 0; i < Math.min(x.length, y.length); i++) walk(x[i], y[i], `${path}[${i}]`); }
  else if (x && typeof x === "object") { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], `${path}.${k}`); }
  else if (x !== y) diffs.push(`${path}: ${JSON.stringify(x)} ≠ ${JSON.stringify(y)}`);
})(a, g, "$");
console.log(diffs.length ? diffs.join("\n") : "không khác");
