// T-095 (20/12/2026): bảng Elliott Pro hai chế độ (cờ elliottPanelV2) — E2E trình duyệt, dữ liệu Gateway thật (GET). Ép cờ phía trình duyệt (E2E_FORCE_FLAG=0 để dùng cờ thật).
//   E2E_FAKE_SESSION=1 node scripts/e2e/elliott-panel-v2.e2e.mjs <URL> [thư mục ảnh] [mã,mã]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const TICKERS = (process.argv[4] || "HPG,FRT").toUpperCase().split(",");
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
async function open(p, T) {
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const input = p.locator('[data-testid="ta-ticker-selector"] input').first();
  await input.waitFor({ timeout: 90_000 }); await input.fill(T); await input.press("Enter");
  await p.locator('[data-dock-tab="elliott"]').waitFor({ timeout: 90_000 }); await p.waitForTimeout(2500);
  await p.locator('[data-dock-tab="elliott"]').click();
}
const browser = await chromium.launch(); const errs = [];
for (const T of TICKERS) {
  console.log(`\n--- ${T} (desktop) ---`);
  const ctx = await newCtx(browser, FORCE ? { elliottPanelV2: true } : null, { width: 1920, height: 1080 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, T);
  await p.locator('[data-testid="elliott-pro-panel-v2"]').waitFor({ timeout: 60_000 }); await p.waitForTimeout(3500);
  const panel = p.locator('[data-testid="elliott-pro-panel-v2"]');
  check((await panel.getAttribute("data-elliott-view")) === "v4", "mặc định chế độ v4");
  for (const k of "abcdefg") check(await p.locator(`[data-testid="qa-block-ew2-${k}"]`).count() === 1, `khối ${k.toUpperCase()} có mặt`);
  check(await p.locator('[data-testid="ew2-answers"] article').count() === 6, "6 câu trả lời (v4)");
  check(await p.locator('[data-testid="ew2-answers"] .qa-pill').count() === 18, "mỗi câu có 3 chip chất lượng");
  const t4 = (await panel.innerText()).replace(/\s+/g, " ");
  check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(t4), "v4: không có chữ MUA / BÁN / TÍN HIỆU");
  check(!/NaN|undefined|Infinity/.test(t4), "v4: không NaN / undefined / Infinity");
  check(/EW-r1[^.]*KHÔNG ĐẠT/.test(t4), "v4: nêu EW-r1 KHÔNG ĐẠT");
  console.log(`  A(v4): ${(await p.locator('[data-testid="ew2-answers"]').innerText()).replace(/\s+/g, " ").slice(0, 380)}`);
  check(await p.locator('[data-testid="elliott-v4-ladder"]').count() === 1, "v4: thang vị trí");
  for (const id of ["auto", "osc", "fib", "guide", "sub", "proj"]) check(await p.locator(`[data-testid="elliott-toggle-${id}"]`).count() === 1, `v4: nút vẽ ${id} (engine sách) có mặt`);
  check(await p.locator('[data-testid="elliott-open-detail"]').count() === 1, "v4: nút Phác đồ chi tiết có mặt");
  check(await p.locator('[data-testid="elliott-v3-row"]').count() === 0, "v4: không hiện dòng cây v3 trong khối sách");
  await p.locator('[data-testid="elliott-toggle-fib"]').click(); await p.waitForTimeout(600);
  check((await p.locator('[data-testid="elliott-toggle-fib"]').getAttribute("aria-pressed")) === "true", "v4: bấm Fibonacci bật lớp");
  await p.locator('[data-testid="elliott-toggle-fib"]').click();
  // T-097: bốn bản vẽ riêng cho cây v4
  for (const k of ["fib", "channel", "sub", "proj"]) check(await p.locator(`[data-testid="ew2-v4opt-${k}"]`).count() === 1, `v4: nút vẽ riêng ${k}`);
  const ds = () => p.evaluate(() => { const e = document.querySelector("[data-overlay-items]"); return e ? { items: +e.dataset.overlayItems, labels: +e.dataset.overlayLabels } : null; });
  await p.locator('[data-testid="ew2-v4opt-fib"]').click(); await p.waitForTimeout(3500);
  const d1 = await ds();
  for (const k of ["channel", "sub", "proj"]) await p.locator(`[data-testid="ew2-v4opt-${k}"]`).click();
  await p.waitForTimeout(3500);
  const d2 = await ds();
  console.log(`  lớp v4 trên chart: ${JSON.stringify(d1)} -> ${JSON.stringify(d2)}`);
  check(!!d1 && !!d2 && d2.items > d1.items, "v4: bật kênh/bậc nhỏ/kịch bản làm tăng số phần tử vẽ trên chart");
  check(!!d2 && d2.labels > 0, "v4: có nhãn được vẽ TRONG khung nhìn (đơn vị giá khớp biểu đồ)");
  await p.locator('[data-testid="ew2-v4opt-fib"]').click();
  await p.waitForTimeout(500);
  await p.locator('[data-testid="ew2-v4opt-fib"]').click();
  for (const k of ["fib", "channel", "sub", "proj"]) check((await p.locator(`[data-testid="ew2-v4opt-${k}"]`).getAttribute("aria-pressed")) === "true", `v4: bật ${k}`);
  check((await p.locator('[data-testid="ew2-layer"]').getAttribute("aria-pressed")) === "true", "v4: bật bản vẽ riêng tự bật lớp v4");
  await p.waitForTimeout(5000);
  if (OUT) await p.screenshot({ path: path.join(OUT, `elliott-v4-chart-${T}.png`), fullPage: false }).catch(() => {});
  for (const k of ["fib", "channel", "sub", "proj"]) await p.locator(`[data-testid="ew2-v4opt-${k}"]`).click();
  const minFs = await p.evaluate(() => { let m = 99; const root = document.querySelector('[data-testid="elliott-pro-panel-v2"]'); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || el.closest("canvas, script, style, [hidden], details:not([open]) > :not(summary)")) continue; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") continue; m = Math.min(m, parseFloat(cs.fontSize)); } return m; });
  check(minFs >= 11, `cỡ chữ DOM nhỏ nhất ≥ 11px (${minFs}px)`);
  check(await p.evaluate(() => { const r = document.querySelector('[data-testid="elliott-pro-panel-v2"]'); return r.scrollWidth <= r.clientWidth + 2; }), "không tràn ngang (desktop)");
  if (OUT) { await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="elliott"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; }); const box = await panel.boundingBox(); if (box) { await p.setViewportSize({ width: 1920, height: Math.min(7000, Math.ceil(box.height) + 300) }); await panel.screenshot({ path: path.join(OUT, `elliott-v4-${T}.png`) }).catch(() => {}); await p.setViewportSize({ width: 1920, height: 1080 }); } }
  await p.locator('[data-testid="ew2-view-v3"]').click(); await p.waitForTimeout(1500);
  check((await panel.getAttribute("data-elliott-view")) === "v3", "chuyển sang v3 beta");
  check(await p.locator('[data-testid="ew2-answers"] article').count() === 6, "6 câu trả lời (v3)");
  check(await p.locator('[data-testid="elliott-v3-frames"]').count() === 1, "v3: khung Tuần/Ngày cây v3");
  check(await p.locator('[data-testid="elliott-pro-scenarios"]').count() === 1 && await p.locator('[data-testid="elliott-backtest"]').count() === 1, "v3: kịch bản + backtest EP5 còn nguyên");
  check(await p.locator('[data-testid="elliott-pro-book"]').count() === 1, "v3: khối Theo sách (engine GET) còn nguyên");
  for (const id of ["auto", "osc", "fib", "guide", "sub", "proj"]) check(await p.locator(`[data-testid="elliott-toggle-${id}"]`).count() === 1, `v3: nút vẽ ${id} có mặt`);
  check(await p.locator('[data-testid="elliott-v3-row"]').count() === 1, "v3: dòng cây v3 còn nguyên");
  const t3 = (await panel.innerText()).replace(/\s+/g, " ");
  check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(t3) && !/NaN|undefined|Infinity/.test(t3), "v3: không từ cấm / NaN");
  check(/lợi thế nhỏ/i.test(t3), "v3: nêu 'lợi thế nhỏ' của sổ kịch bản");
  console.log(`  A(v3): ${(await p.locator('[data-testid="ew2-answers"]').innerText()).replace(/\s+/g, " ").slice(0, 380)}`);
  if (OUT) { const box = await panel.boundingBox(); if (box) { await p.setViewportSize({ width: 1920, height: Math.min(7000, Math.ceil(box.height) + 300) }); await panel.screenshot({ path: path.join(OUT, `elliott-v3-${T}.png`) }).catch(() => {}); } }
  await ctx.close();
}
{
  const ctx = await newCtx(browser, FORCE ? { elliottPanelV2: true } : null, { width: 390, height: 844 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  console.log("\n--- điện thoại 390px ---");
  await open(p, "HPG").catch(() => {});
  if (await p.locator('[data-testid="elliott-pro-panel-v2"]').count()) check(await p.evaluate(() => { const r = document.querySelector('[data-testid="elliott-pro-panel-v2"]'); return r.scrollWidth - r.clientWidth <= 2; }), "390px: không tràn ngang");
  else console.log("  (bỏ qua: dock Elliott trên điện thoại cần thao tác khác)");
  await ctx.close();
}
if (FORCE) { // cờ thật trên Gateway đã bật (20/12) nên ép TẮT phía trình duyệt
  const ctx = await newCtx(browser, { elliottPanelV2: false }, { width: 1600, height: 900 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, "HPG"); await p.waitForTimeout(3000);
  console.log("\n--- cờ tắt (Gateway thật) ---");
  check(await p.locator('[data-testid="elliott-pro-panel-v2"]').count() === 0 && await p.locator('[data-testid="elliott-pro-panel"]').count() === 1, "cờ tắt: bảng Elliott Pro cũ còn nguyên, không có v2");
  await ctx.close();
}
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
