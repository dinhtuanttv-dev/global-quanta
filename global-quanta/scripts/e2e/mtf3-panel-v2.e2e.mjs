// T-093 (20/12/2026): bảng Cấu trúc MTF v2 (cờ mtf3PanelV2) — E2E trình duyệt trên bản dựng, dữ liệu Gateway thật (GET).
// Ép cờ ở phía trình duyệt (E2E_FORCE_FLAG=0 để dùng cờ thật của Gateway). Chạy:
//   E2E_FAKE_SESSION=1 node scripts/e2e/mtf3-panel-v2.e2e.mjs <URL> [thư mục ảnh] [mã,mã]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const TICKERS = (process.argv[4] || "HPG,SHS").toUpperCase().split(",");
const FORCE = process.env.E2E_FORCE_FLAG !== "0";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }
const SESSION = JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } });
async function newCtx(browser, flags, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript((s) => { localStorage.setItem("gq_session_v2", s); }, SESSION);
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (flags && /\/api\/market\/features(\?|$)/.test(url)) {
      try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); const j = await r.json(); return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ ...j, ...flags }) }); } catch { /* rơi xuống */ }
    }
    if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); } catch { await route.abort().catch(() => {}); }
  });
  return ctx;
}
async function openStructure(p, T) {
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const input = p.locator('[data-testid="ta-ticker-selector"] input').first();
  await input.waitFor({ timeout: 90_000 }); await input.fill(T); await input.press("Enter");
  await p.locator('[data-dock-tab="structure"]').waitFor({ timeout: 90_000 }); await p.waitForTimeout(2500);
  await p.locator('[data-dock-tab="structure"]').click();
  const on = p.getByRole("button", { name: /Bật Cấu trúc MTF/ });
  if (await on.count()) { await on.first().click(); await p.waitForTimeout(2500); }
}
const browser = await chromium.launch();
const errs = [];
for (const T of TICKERS) {
  console.log(`\n--- ${T} (desktop) ---`);
  const ctx = await newCtx(browser, FORCE ? { mtf3PanelV2: true, mtf3Space3d: true } : null, { width: 1920, height: 1080 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await openStructure(p, T);
  await p.locator('[data-testid="mtf3-panel-v2"]').waitFor({ timeout: 60_000 });
  await p.waitForTimeout(2500);
  const txt = (await p.locator('[data-testid="mtf3-panel-v2"]').innerText()).replace(/\s+/g, " ");
  for (const k of "abcdeg") check(await p.locator(`[data-testid="qa-block-mtf3v2-${k}"]`).count() === 1, `khối ${k.toUpperCase()} có mặt`);
  check(await p.locator('[data-testid="qa-block-mtf3v2-f"]').count() === 1, "khối F (Mô phỏng 3D) có mặt khi cờ 3D bật");
  const nAns = await p.locator('[data-testid="mtf3v2-answers"] article').count();
  check(nAns === 6, `6 câu trả lời (${nAns})`);
  check(await p.locator('[data-testid="mtf3v2-answers"] .qa-pill').count() === 18, "mỗi câu có 3 chip chất lượng");
  check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(txt), "không có chữ MUA / BÁN / TÍN HIỆU");
  check(!/NaN|undefined|Infinity/.test(txt), "không NaN / undefined / Infinity");
  check(!/[\u3040-\u30ff\u3400-\u9fff]/.test(txt), "không còn chữ Nhật trong phần hiển thị");
  check(/H3 ngoài mẫu −2,80%/.test(txt) && /3\.0\.0-s6/.test(txt), "nêu H3 ngoài mẫu và phiên bản kiểm định 3.0.0-s6");
  console.log(`  A: ${(await p.locator('[data-testid="mtf3v2-answers"]').innerText()).replace(/\s+/g, " ").slice(0, 420)}`);
  // cỡ chữ tính toán nhỏ nhất của chữ DOM trong khung v2 (loại canvas)
  const minFs = await p.evaluate(() => { let m = 99; const root = document.querySelector('[data-testid="mtf3-panel-v2"]'); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || el.closest("canvas, script, style, [hidden], details:not([open]) > :not(summary)")) continue; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") continue; m = Math.min(m, parseFloat(cs.fontSize)); } return m; });
  check(minFs >= 11, `cỡ chữ DOM nhỏ nhất ≥ 11px (${minFs}px)`);
  const noOverflow = await p.evaluate(() => { const r = document.querySelector('[data-testid="mtf3-panel-v2"]'); return r.scrollWidth <= r.clientWidth + 2; });
  check(noOverflow, "không tràn ngang trên desktop");
  // thu gọn khối D và neo
  const d = p.locator('[data-testid="qa-block-mtf3v2-d"]');
  await d.getByRole("button", { name: /Thu gọn/ }).click();
  check(await d.locator(".qa-block-body").getAttribute("hidden") !== null, "thu gọn khối D");
  await p.locator('[data-testid="qa-nav"] button', { hasText: "Nền giá" }).click(); await p.waitForTimeout(400);
  check(await d.locator(".qa-block-body").getAttribute("hidden") === null, "bấm neo mở lại khối D");
  if (OUT) { const el = p.locator('[data-testid="mtf3-panel-v2"]'); await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="structure"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; }); await el.scrollIntoViewIfNeeded(); const box = await el.boundingBox(); if (box) { await p.setViewportSize({ width: 1920, height: Math.min(7000, Math.ceil(box.height) + 300) }); await el.screenshot({ path: path.join(OUT, `mtf3v2-${T}.png`) }).catch(() => {}); } }
  await ctx.close();
}
// điện thoại 390 + cờ tắt
{
  const ctx = await newCtx(browser, FORCE ? { mtf3PanelV2: true } : null, { width: 390, height: 844 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await openStructure(p, "HPG").catch(() => {});
  console.log("\n--- điện thoại 390px ---");
  const ok = await p.locator('[data-testid="mtf3-panel-v2"]').count();
  if (ok) {
    const over = await p.evaluate(() => { const r = document.querySelector('[data-testid="mtf3-panel-v2"]'); return r.scrollWidth - r.clientWidth; });
    check(over <= 2, `390px: không tràn ngang (${over}px)`);
  } else console.log("  (bỏ qua: dock cấu trúc trên điện thoại cần thao tác khác)");
  await ctx.close();
}
{
  const ctx = await newCtx(browser, null, { width: 1600, height: 900 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await openStructure(p, "HPG"); await p.waitForTimeout(2500);
  const off = (await p.locator('[data-testid="mtf3-panel-v2"]').count()) === 0;
  console.log("\n--- cờ tắt (Gateway thật) ---");
  if (FORCE) check(off && (await p.locator('[data-testid="mtf3-tab-overview"]').count()) === 1, "cờ tắt: bảng cũ còn nguyên (tab Tóm tắt), không có v2");
  await ctx.close();
}
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
