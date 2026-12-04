// Lớp chart "Wyckoff Pro" (04/12/2026) — kiểm trên một bản dựng thật, 2 khổ (1920, 390).
// Chạy: node scripts/e2e/wyckoff-pro-chart.e2e.mjs <URL bản dựng> [thư mục ảnh]   (E2E_FAKE_SESSION=1 với bản dựng cục bộ)
// Kiểm: hộp Chỉ báo có mục Wyckoff Pro, mặc định TẮT; bật → tải lịch sử dài Gateway (elliott/history), công tắc bật;
//       0 lỗi trang, 0 tràn ngang. Ảnh chart lưu để xem lớp vẽ (canvas).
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
  const errs = [], hist = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("request", (q) => { if (/\/api\/market\/elliott\/history/.test(q.url())) hist.push(q.url()); });
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.waitForTimeout(2000);
  if (await p.locator("#login-email").count()) {
    if (!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD) { console.error("Cần E2E_EMAIL/E2E_PASSWORD hoặc E2E_FAKE_SESSION=1."); process.exit(2); }
    await p.fill("#login-email", process.env.E2E_EMAIL); await p.fill("#login-password", process.env.E2E_PASSWORD); await p.click(".login-btn"); await p.waitForTimeout(2500);
  }
  // Máy tính: nút Chỉ báo trên thanh công cụ; điện thoại: Lớp → Hộp Chỉ báo.
  const mob = p.locator('[data-testid="mobile-layers"]:visible').first();
  const btn = p.locator('[data-testid="indicators-btn"]:visible').first();
  await Promise.race([btn.waitFor({ timeout: 90_000 }), mob.waitFor({ timeout: 90_000 })]).catch(() => {});
  await p.waitForTimeout(3000);
  if (await mob.count()) { await mob.click().catch(() => {}); await p.waitForTimeout(500); }
  await btn.click().catch(() => {});
  await p.locator('[data-testid="indicator-search"]').fill("wyckoff pro").catch(() => {});
  const tg = p.locator('[data-picker-layer="wyckoffPro"]').first();
  await tg.waitFor({ timeout: 15_000 }).catch(() => {});
  check(W, (await tg.count()) === 1, "hộp Chỉ báo có mục Wyckoff Pro");
  if (!(await tg.count())) { await ctx.close(); continue; }
  check(W, (await tg.getAttribute("aria-pressed")) === "false", "Wyckoff Pro mặc định tắt");
  const n0 = hist.length;
  await tg.click().catch(() => {});
  await p.waitForTimeout(500);
  check(W, (await tg.getAttribute("aria-pressed")) === "true", "bật được Wyckoff Pro");
  await p.keyboard.press("Escape");
  // Lịch sử dài có thể đã được thẻ Wyckoff tải trước (SWR dùng lại) → chỉ cần đã có ít nhất một lần tải.
  for (let i = 0; i < 30 && hist.length === 0; i++) await p.waitForTimeout(1000);
  check(W, hist.length > 0, `có lịch sử dài Gateway (${n0 ? "đã tải trước" : "tải khi bật"}: ${[...new Set(hist.map((u) => new URL(u).search))].join(" ")})`);
  await p.waitForTimeout(2500);
  if (OUT) await p.screenshot({ path: path.join(OUT, `wyckoff-pro-chart-${W}.png`) });
  check(W, (await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, "không tràn ngang");
  check(W, errs.length === 0, `không lỗi trang (${errs.slice(0, 2).join(" | ")})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.error(`KHÔNG ĐẠT ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("ĐẠT");
