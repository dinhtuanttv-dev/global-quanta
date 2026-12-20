// T-088 (20/12/2026): chụp và đo tab Thế giới, bản 1 (mặc định) và bản 2 (?worldUi=v2), ở 1920 và 390px, cả 5 tab con.
// Chạy (từ global-quanta/, cần playwright của backend):
//   npm run build && npx vite preview --port 4319 &
//   E2E_FAKE_SESSION=1 node scripts/e2e/world-ui-v2-shots.mjs http://localhost:4319 <thư mục ảnh> [json ra]
// Đo trong #main-tab-panel: chữ < 11px ngoài SVG (bản 2 phải 0; chữ < 12px chỉ báo số, vì ô bản đồ nhiệt của động cơ là biểu đồ), chữ nét ≥ 700 (bản 2 phải 0), số thẻ .kntg-card, tràn ngang (phải 0),
// lỗi trang (phải 0). Dữ liệu thật qua Gateway (chỉ GET), phiên giả — cùng cách với ui-tabs-audit.mjs.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:4319", OUT = process.argv[3], JOUT = process.argv[4];
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const SUBS = ["overview", "sectors", "markets", "transmission", "evidence"];
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const res = {};
let bad = 0;
const browser = await chromium.launch();
for (const W of [1920, 390]) {
  for (const ui of ["v1", "v2"]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
    await ctx.addInitScript(() => localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } })));
    await ctx.route(GW, async (route) => {
      const req = route.request();
      const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
      try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); }
      catch { await route.abort().catch(() => {}); }
    });
    for (const sub of SUBS) {
      const p = await ctx.newPage();
      const errs = []; p.on("pageerror", (e) => errs.push(e.message));
      await p.addInitScript((s) => localStorage.setItem("gq.world.tab.v1", s), sub);
      await p.goto(`${BASE}/?tab=ket-noi-the-gioi&worldUi=${ui}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await p.locator('[data-testid="world-center"]').waitFor({ timeout: 90_000 });
      await p.waitForTimeout(12000);
      const m = await p.evaluate(() => {
        const panel = document.querySelector("#main-tab-panel");
        const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
        const texts = [...panel.querySelectorAll("*")].filter((e) => !e.closest("svg") && !e.closest("canvas") && vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
        const fsz = texts.map((e) => parseFloat(getComputedStyle(e).fontSize));
        const heavy = texts.filter((e) => Number(getComputedStyle(e).fontWeight) >= 700).length;
        return {
          v2: !!panel.querySelector(".kntg-v2"), texts: texts.length, under12: fsz.filter((f) => f < 12).length, under11: fsz.filter((f) => f < 11).length,
          heavy, cards: panel.querySelectorAll(".kntg-card").length, textColors: new Set(texts.map((e) => getComputedStyle(e).color)).size,
          overflow: document.documentElement.scrollWidth - window.innerWidth, height: Math.round(panel.scrollHeight),
        };
      });
      m.errors = errs.length;
      const key = `${ui}-${sub}-${W}`;
      res[key] = m;
      const fail = m.overflow > 0 || m.errors > 0 || (ui === "v2" && (m.under11 > 0 || m.heavy > 0 || !m.v2));
      if (fail) bad++;
      console.log(fail ? "LỖI" : "đạt", key, JSON.stringify(m));
      if (OUT) await p.screenshot({ path: `${OUT}/${key}.png`, fullPage: true });
      await p.close();
    }
    await ctx.close();
  }
}
await browser.close();
if (JOUT) fs.writeFileSync(JOUT, JSON.stringify(res, null, 1));
console.log(bad ? `${bad} trang chưa đạt` : "tất cả đạt");
process.exitCode = bad ? 1 : 0;
