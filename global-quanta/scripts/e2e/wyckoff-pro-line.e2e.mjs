// Chạy: node scripts/e2e/wyckoff-pro-line.e2e.mjs <URL bản dựng> [thư mục ảnh]   (E2E_FAKE_SESSION=1 với bản dựng cục bộ)
// Kiểm: tab Kỹ thuật → SMC · VSA · Wyckoff có dòng "Wyckoff Pro · thử nghiệm", Ngày + Tuần đã tính (không còn "đang tải"), 0 lỗi trang, 0 tràn ngang.
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  if (process.env.E2E_FAKE_SESSION === "1") {
    await ctx.addInitScript(() => {
      localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
    });
    await ctx.route(GW, async (route) => {
      const req = route.request();
      const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
      try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); } catch { await route.abort().catch(() => {}); }
    });
  }
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const tab = p.getByRole("button", { name: /SMC · VSA · Wyckoff/ }).first();
  await tab.waitFor({ timeout: 90_000 }).catch(() => {});
  if (await tab.count()) await tab.click().catch(() => {});
  const box = p.locator('[data-testid="wyckoff-pro"]').first();
  await box.waitFor({ timeout: 90_000 }).catch(() => {});
  check(W, (await box.count()) > 0, "có dòng Wyckoff Pro");
  await p.waitForFunction(() => { const d = document.querySelector('[data-testid="wyckoff-pro-W"]'); return d && !/đang tải/.test(d.textContent || ""); }, null, { timeout: 90_000 }).catch(() => {});
  const txt = (await box.count()) ? await box.innerText() : "";
  console.log("   " + txt.replace(/\n/g, " | "));
  check(W, /thử nghiệm/.test(txt), "có nhãn thử nghiệm");
  check(W, /Ngày: (?!đang tải)/.test(txt) && /Tuần: (?!đang tải)/.test(txt), "Ngày + Tuần đã tính");
  const ow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(W, ow <= 1, `không tràn ngang (${ow}px)`);
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
  if (OUT) { const vis = p.locator('[data-testid="wyckoff-pro"]:visible').first(); await vis.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {}); await p.screenshot({ path: path.join(OUT, `wyckoff-pro-${W}.png`) }); }
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `KHÔNG ĐẠT (${fails.length})` : "ĐẠT");
process.exit(fails.length ? 1 : 0);
