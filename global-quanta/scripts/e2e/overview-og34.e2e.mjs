// OG3 + OG4 (05/12/2026, docs/overview-glass/00 §3): bảng Siêu Quét bớt màu + tab con Thị trường thành thẻ kính — 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/overview-og34.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: chấm Đồng Thuận ≤ 5 tông; Tích luỹ / Phân phối xám; pips đơn sắc; số mono; 3 khối Thị trường là thẻ kính; 0 tràn; 0 lỗi trang.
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
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); }
    catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  // OG3: bảng Siêu Quét
  await p.goto(`${BASE}/?tab=tong-quan&view=bang`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator(".scan-table tbody tr[data-ticker]").first().waitFor({ timeout: 90_000 });
  await p.waitForTimeout(1500);
  const s = await p.evaluate(() => {
    const dots = new Set([...document.querySelectorAll(".scan-conf")].map((e) => getComputedStyle(e, "::before").backgroundColor));
    const tones = [...document.querySelectorAll(".scan-conf")].every((e) => e.dataset.tone);
    const glyph = [...document.querySelectorAll(".scan-trend-glyph")].map((g) => ({ t: g.parentElement.textContent.trim(), c: getComputedStyle(g).color }));
    const midColors = new Set(glyph.filter((g) => /Accumulation|Distribution/.test(g.t)).map((g) => g.c));
    const pip = document.querySelector(".scan-pips i.on:not(.bad)");
    const sigIcon = document.querySelector(".scan-sig svg");
    const num = document.querySelector(".scan-table td.num");
    return { dots: dots.size, tones, midColors: [...midColors], pip: pip ? getComputedStyle(pip).backgroundColor : null,
      sigIcon: sigIcon ? getComputedStyle(sigIcon).color : null, numFont: num ? getComputedStyle(num).fontFamily.split(",")[0] : "",
      overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  // OG4: tab con Thị trường
  await p.locator('[data-testid="overview-view-thi-truong"]').click();
  await p.locator('[data-testid="market-center"]').waitFor({ timeout: 60_000 });
  await p.locator('[data-testid="trading-matrix"]').waitFor({ timeout: 60_000 });
  await p.waitForTimeout(2500);
  const m = await p.evaluate(() => {
    const cards = ["market-center", "trading-matrix", "vn-band"].map((id) => document.querySelector(`.ov-market [data-testid="${id}"]`));
    return { found: cards.filter(Boolean).length, radius: cards.map((c) => c ? getComputedStyle(c).borderTopLeftRadius : ""),
      bgImg: cards.map((c) => c ? getComputedStyle(c).backgroundImage.slice(0, 15) : ""),
      headline: (() => { const h = document.querySelector('[data-testid="mx-headline"]'); return h ? getComputedStyle(h).borderTopColor : null; })(),
      overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  if (OUT) await p.screenshot({ path: path.join(OUT, `overview-market-glass-${W}.png`) });
  console.log(`[${W}] ${JSON.stringify({ s, m })}`);
  check(W, s.tones && s.dots <= 5, `OG3 chấm Đồng Thuận ≤ 5 tông theo nghĩa (${s.dots})`);
  check(W, s.midColors.every((c) => c === "rgb(154, 165, 174)"), `OG3 Tích luỹ / Phân phối xám (${s.midColors.join(",") || "không có dòng"})`);
  check(W, !s.pip || s.pip === "rgb(201, 209, 216)", `OG3 pips F-Score đơn sắc (${s.pip})`);
  check(W, !s.sigIcon || s.sigIcon !== "rgb(121, 168, 255)", `OG3 icon tín hiệu trung tính (${s.sigIcon})`);
  check(W, /IBM Plex Mono/.test(s.numFont), `OG3 số vẫn mono (${s.numFont})`);
  check(W, m.found === 3, `OG4 đủ 3 khối Thị trường (${m.found})`);
  check(W, m.radius.every((r) => r === (W < 641 ? "16px" : "22px")), `OG4 thẻ kính bo ${W < 641 ? 16 : 22}px (${m.radius.join(",")})`);
  check(W, m.bgImg.every((b) => b.startsWith("linear-gradient")), "OG4 nền kính gradient");
  check(W, !m.headline || !/251, 191, 36|245, 158, 11/.test(m.headline), `OG4 dòng tóm tắt bỏ viền vàng (${m.headline})`);
  check(W, s.overflow <= 0 && m.overflow <= 0, `không tràn ngang (${s.overflow}/${m.overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang (${errs.length}${errs.length ? ": " + errs[0] : ""})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT tất cả.");
