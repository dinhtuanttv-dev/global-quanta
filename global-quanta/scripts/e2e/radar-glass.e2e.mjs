// RD-R1 (06/12/2026, docs/radar-upgrade/01): Elite Command Radar theo chuẩn kính dùng chung — 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/radar-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: cột phải có .q-glass; SVG radar không còn <text>; mọi chữ hiển thị trong cột ≥ 11px (trừ thân Tin tức thông minh — giữ nguyên);
//       nhãn ngành không tràn khỏi cột; ô nguồn không cắt chữ; badge ĐÃ KIỂM ĐỊNH một dòng; bấm chấm -> khối giải trình ngay dưới radar;
//       chú giải gập mặc định; 0 tràn ngang; 0 lỗi trang. Dữ liệu thật qua Gateway (chỉ GET), phiên giả, nguồn ◆ Danh mục Elite HL.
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
    localStorage.setItem("gq.radar.source.v1", "elite-hl");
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
  await p.goto(`${BASE}/?tab=tong-quan`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="insight-glass"]').waitFor({ timeout: 90_000 });
  await p.locator('[data-testid="radar-stage"] svg [role="button"]').first().waitFor({ timeout: 90_000 });
  await p.waitForTimeout(6000);

  const m = await p.evaluate(() => {
    const col = document.querySelector('[data-testid="insight-glass"]');
    const colR = col.getBoundingClientRect();
    const news = document.querySelector('section.news-block');
    const texts = [...col.querySelectorAll("*")].filter((e) => !news?.contains(e) && !e.closest("svg") && !e.closest("select") && e.getClientRects().length
      && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).visibility !== "hidden" && !e.closest("details:not([open]) > div"));
    const small = texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => `${e.tagName}.${e.className}:${e.textContent.trim().slice(0, 20)}`);
    const sectors = [...document.querySelectorAll(".radar-lbl-sector")].map((e) => e.getBoundingClientRect());
    const card = document.querySelector("section.radar-block").getBoundingClientRect();
    const sel = document.querySelector('[data-testid="radar-source"]');
    const badge = document.querySelector('[data-testid="radar-stealth-edge"]');
    return {
      glass: col.classList.contains("q-glass"), svgText: document.querySelectorAll('[data-testid="radar-stage"] svg text').length,
      texts: texts.length, small, sectorOut: sectors.filter((r) => r.left < card.left - 1 || r.right > card.right + 1).length, sectors: sectors.length,
      selClip: sel.scrollWidth > sel.clientWidth + 1, selW: Math.round(sel.getBoundingClientRect().width),
      badgeLines: badge ? badge.getClientRects().length : null, legendOpen: document.querySelector('[data-testid="radar-legend"]').open,
      overflow: document.documentElement.scrollWidth - window.innerWidth, colW: Math.round(colR.width),
      tickLbl: document.querySelectorAll(".radar-lbl-tk").length, tickFont: parseFloat(getComputedStyle(document.querySelector(".radar-lbl-tk") ?? col).fontSize),
      cardH: Math.round(card.height),
    };
  });
  console.log(W, JSON.stringify({ ...m, small: m.small.slice(0, 6) }));
  check(W, m.glass, "cột phải có .q-glass (chuẩn kính dùng chung)");
  check(W, m.svgText === 0, `SVG radar không còn <text> (${m.svgText})`);
  check(W, m.small.length === 0, `chữ < 11px trong cột (trừ Tin tức): ${m.small.length} ${m.small.slice(0, 3).join(" | ")}`);
  check(W, m.tickLbl > 0 && m.tickFont >= 11, `nhãn mã trên radar ${m.tickLbl} cái, cỡ ${m.tickFont}px`);
  check(W, m.sectorOut === 0, `nhãn ngành nằm trong thẻ (${m.sectors} nhãn, tràn ${m.sectorOut})`);
  check(W, !m.selClip, `ô nguồn không cắt chữ (rộng ${m.selW}px)`);
  check(W, m.badgeLines === null || m.badgeLines === 1, `badge ĐÃ KIỂM ĐỊNH một dòng (${m.badgeLines})`);
  check(W, m.legendOpen === false, "chú giải gập mặc định");
  check(W, m.overflow <= 0, `không tràn ngang (${m.overflow})`);

  // Bấm một chấm -> khối giải trình ngay dưới radar.
  const node = p.locator('[data-testid="radar-stage"] svg [role="button"]').first();
  await node.click({ force: true });
  await p.locator('[data-testid="radar-focus"]').waitFor({ timeout: 15_000 });
  const gap = await p.evaluate(() => {
    const st = document.querySelector('[data-testid="radar-stage"]').getBoundingClientRect();
    const f = document.querySelector('[data-testid="radar-focus"]').getBoundingClientRect();
    return Math.round(f.top - st.bottom);
  });
  check(W, gap >= 0 && gap < 40, `giải trình mã chọn ngay dưới radar (cách ${gap}px)`);
  if (OUT) await p.locator('[data-testid="insight-glass"]').screenshot({ path: `${OUT}/radar-r1-${W}.png` });
  check(W, errs.length === 0, `0 lỗi trang ${errs.slice(0, 2).join(" | ")}`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\n✖ ${fails.length} lỗi`); process.exit(1); }
console.log("\n✔ RD-R1 đạt cả 2 khổ");
