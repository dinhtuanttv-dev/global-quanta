// Đối chiếu route Project A: bản chạy qua bộ chuyển đổi Gateway (gói vendor/qmsRoutes.mjs) so với Project A trên production.
// Chỉ GET công khai, không ghi gì. Dùng: node backend/scripts/qms-routes-parity.mjs [--a=https://tuan-quant-scanner-psi.vercel.app] [--json=ra.json]
// Kho Cổ tức cần bí mật: chạy qua `railway run -p … -s gateway -e production -- node backend/scripts/qms-routes-parity.mjs` (bí mật không được in).
// Kết quả mỗi route: GIỐNG HỆT | CÙNG CẤU TRÚC (khác giá trị — dữ liệu sống) | KHÁC CẤU TRÚC | KHÁC TRẠNG THÁI | LỖI.
import express from "express";
import { createQmsRoutes } from "../src/routes/qmsRoutes.js";
import { writeFileSync } from "node:fs";

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const A = arg("a", "https://tuan-quant-scanner-psi.vercel.app").replace(/\/+$/, "");
const GW = arg("gw", "https://gateway-production-1da0.up.railway.app");
process.env.MARKET_GATEWAY_URL = GW;
process.env.COTUC_STORE_URL = GW;
if (!process.env.CRON_SECRET && process.env.PROJECT_A_CRON_SECRET) process.env.CRON_SECRET = process.env.PROJECT_A_CRON_SECRET;

export const SAMPLES = [
  "/api/ohlcv?ticker=FPT&range=3mo&limit=30", "/api/ohlcv?ticker=VNINDEX&limit=20", "/api/universe",
  "/api/market-data?limit=5", "/api/market-data/breadth", "/api/proxy/yahoo?symbols=SPY,%5EGSPC",
  "/api/catalysts/domestic-events", "/api/catalysts/latest",
  "/api/cotuc/annual-earnings-calendar?ticker=FPT", "/api/cotuc/cycle-paths?ticker=FPT", "/api/cotuc/earnings?ticker=FPT",
  "/api/cotuc/earnings-cycle-paths?ticker=FPT&quarter=1", "/api/cotuc/earnings-cycle-stats?ticker=FPT&quarter=1",
  "/api/cotuc/earnings-signal?ticker=FPT", "/api/cotuc/earnings-signals", "/api/cotuc/fundamentals?ticker=FPT",
  "/api/cotuc/quality-score", "/api/cotuc/seasonal-opportunities", "/api/locnganh/signal-tracking",
];

const shape = (v, d = 0) => {
  if (v === null) return "null";
  if (Array.isArray(v)) return d > 4 ? "[]" : `[${v.length ? shape(v[0], d + 1) : ""}]`;
  if (typeof v === "object") return d > 4 ? "{}" : `{${Object.keys(v).sort().map((k) => `${k}:${shape(v[k], d + 1)}`).join(",")}}`;
  return typeof v;
};

async function main() {
  const { routes } = await import("../src/market/vendor/qmsRoutes.mjs");
  const app = express();
  app.use("/api", createQmsRoutes({ gate: () => null, load: async () => ({ routes }) }));
  app.use((req, res) => res.status(404).json({ error: "404" }));
  const server = app.listen(0);
  const local = `http://127.0.0.1:${server.address().port}`;
  const out = [];
  for (const p of SAMPLES) {
    const row = { path: p };
    try {
      const t0 = Date.now();
      const [a, g] = await Promise.all([
        fetch(A + p, { signal: AbortSignal.timeout(70_000) }).then(async (r) => ({ status: r.status, text: await r.text() })),
        fetch(local + p, { signal: AbortSignal.timeout(70_000) }).then(async (r) => ({ status: r.status, text: await r.text(), via: r.headers.get("x-qms-route") })),
      ]);
      row.ms = Date.now() - t0; row.aStatus = a.status; row.gStatus = g.status; row.via = g.via; row.aBytes = a.text.length; row.gBytes = g.text.length;
      if (a.status !== g.status) row.verdict = "KHÁC TRẠNG THÁI";
      else if (a.text === g.text) row.verdict = "GIỐNG HỆT";
      else {
        let aj, gj;
        try { aj = JSON.parse(a.text); gj = JSON.parse(g.text); } catch { row.verdict = "KHÁC (không phải JSON)"; out.push(row); continue; }
        row.verdict = shape(aj) === shape(gj) ? "CÙNG CẤU TRÚC" : "KHÁC CẤU TRÚC";
        if (row.verdict === "KHÁC CẤU TRÚC") { row.aShape = shape(aj).slice(0, 300); row.gShape = shape(gj).slice(0, 300); }
      }
      if (row.gStatus >= 400) row.gBody = g.text.slice(0, 160);
    } catch (e) { row.verdict = "LỖI"; row.error = String(e?.message ?? e).slice(0, 160); }
    out.push(row);
  }
  server.close();
  for (const r of out) console.log(`${(r.verdict ?? "?").padEnd(18)} ${String(r.aStatus ?? "-")}/${String(r.gStatus ?? "-")}  ${r.path}${r.gBody ? "  « " + r.gBody : ""}${r.error ? "  « " + r.error : ""}`);
  const count = {}; for (const r of out) count[r.verdict] = (count[r.verdict] ?? 0) + 1;
  console.log("\nTổng:", count);
  const j = arg("json", ""); if (j) writeFileSync(j, JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error("LỖI", e); process.exit(1); });
