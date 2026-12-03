// Wyckoff Pro · WP0 (04/12/2026) — kiểm trang duyệt nhãn Wyckoff (?wyckoffGold=1) trên bản dựng thật, 2 khổ (1920, 390).
// Chạy: node scripts/e2e/wyckoff-gold.e2e.mjs <URL bản dựng> [thư mục ảnh]   (E2E_FAKE_SESSION=1 với bản dựng cục bộ, như elliott-v4.e2e.mjs)
// Kiểm: trang hiện, chart có canvas, số cấu trúc khớp bản nháp, chuyển khung / mã, tiêu chí sạch, 0 lỗi trang, 0 tràn ngang.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const gold = JSON.parse(fs.readFileSync("src/lib/quant-core/wyckoffPro/gold/wp0.gold.json", "utf8"));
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
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&wyckoffGold=1`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const page = p.locator('[data-testid="wyckoff-gold-review"]');
  await page.waitFor({ timeout: 90_000 }).catch(() => {});
  check(W, (await page.count()) > 0, "có trang duyệt nhãn Wyckoff");
  await p.locator('[data-testid="wyckoff-gold-provenance"]').waitFor({ timeout: 60_000 }).catch(() => {});
  check(W, (await p.locator('[data-testid="wyckoff-gold-provenance"]').count()) > 0, "đã tải lịch sử dài từ Gateway (có dòng nguồn)");
  check(W, (await p.locator('[data-testid="wyckoff-gold-chart"] canvas').count()) > 0, "chart có canvas");
  const first = gold.symbols[0];
  check(W, (await p.locator('[data-testid="wyckoff-gold-structure"]').count()) === first.frames.W.structures.length, `${first.symbol} Tuần: ${first.frames.W.structures.length} cấu trúc`);
  check(W, /không vi phạm/.test(await p.locator('[data-testid="wyckoff-gold-rules"]').innerText()), "tiêu chí sạch");
  if (OUT) await p.screenshot({ path: path.join(OUT, `wyckoff-gold-${W}-W.png`), fullPage: false });
  await p.locator('[data-testid="wyckoff-gold-tf-D"]').click();
  await p.waitForTimeout(1500);
  check(W, (await p.locator('[data-testid="wyckoff-gold-structure"]').count()) === first.frames.D.structures.length, `${first.symbol} Ngày: ${first.frames.D.structures.length} cấu trúc`);
  await p.locator('[data-testid="wyckoff-gold-symbol"]').selectOption(gold.symbols[1].symbol);
  await p.waitForTimeout(2500);
  check(W, (await p.locator('[data-testid="wyckoff-gold-structure"]').count()) === gold.symbols[1].frames.D.structures.length, `${gold.symbols[1].symbol} Ngày: đúng số cấu trúc`);
  await p.locator('[data-testid="wyckoff-gold-structure"] button').first().click();
  await p.waitForTimeout(800);
  if (OUT) await p.screenshot({ path: path.join(OUT, `wyckoff-gold-${W}-D.png`), fullPage: false });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(W, overflow <= 1, `không tràn ngang (${overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.error(`KHÔNG ĐẠT ${fails.length}: ${fails.join("; ")}`); process.exit(1); }
console.log("ĐẠT");
