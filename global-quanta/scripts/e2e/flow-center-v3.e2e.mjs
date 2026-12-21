// T-102 (21/12/2026): Trung tâm Dòng tiền v3 (cờ flowCenterV3, cần taFlowCenter) — E2E trình duyệt, dữ liệu Gateway thật (GET). Ép cờ phía trình duyệt (E2E_FORCE_FLAG=0 để dùng cờ thật).
//   E2E_FAKE_SESSION=1 node scripts/e2e/flow-center-v3.e2e.mjs <URL> [thư mục ảnh] [mã,mã]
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
  await p.locator('[data-dock-tab="flow"]').waitFor({ timeout: 90_000 }); await p.waitForTimeout(2500);
  // Tab 'flow' không phải tab mặc định; chỉ bấm khi bảng chưa hiện (tránh gập dock).
  if (!(await p.locator('[data-testid="flow-center-v3"], [data-testid="flow-center"]').first().isVisible().catch(() => false))) await p.locator('[data-dock-tab="flow"]').click();
}
const browser = await chromium.launch(); const errs = [];
const inkOf = (p) => p.evaluate(() => { const c = document.querySelector('[data-testid="fc3-canvas"]'); if (!c) return -1; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
const hashOf = (p) => p.evaluate(() => { const c = document.querySelector('[data-testid="fc3-canvas"]'); if (!c) return ""; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return String(h); });
for (const T of TICKERS) {
  console.log(`\n--- ${T} (desktop) ---`);
  const ctx = await newCtx(browser, FORCE ? { flowCenterV3: true, taFlowCenter: true } : null, { width: 1920, height: 1080 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, T);
  const panel = p.locator('[data-testid="flow-center-v3"]');
  await panel.waitFor({ timeout: 60_000 }); await p.waitForTimeout(4000);
  for (const k of "abcdefg") check(await p.locator(`[data-testid="qa-block-fc3-${k}"]`).count() === 1, `khối ${k.toUpperCase()} có mặt`);
  check(await p.locator('[data-testid="fc3-answers"] article').count() === 6, "6 câu trả lời");
  check(await p.locator('[data-testid="fc3-answers"] .qa-pill').count() === 18, "mỗi câu 3 chip chất lượng");
  const fresh = (await p.locator('[data-testid="qa-block-fc3-a"]').innerText() + " " + await p.locator('[data-testid="qa-block-fc3-c"]').innerText()).replace(/\s+/g, " ");
  check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(fresh) && !/\bIV\b|implied/i.test(fresh), "khối A và C: không MUA / BÁN / TÍN HIỆU / IV");
  check(!/NaN|undefined|Infinity/.test((await panel.innerText())), "không NaN / undefined / Infinity");
  console.log(`  A: ${(await p.locator('[data-testid="fc3-answers"]').innerText()).replace(/\s+/g, " ").slice(0, 380)}`);
  console.log(`  C: ${(await p.locator('[data-testid="fc3-summary"]').innerText()).replace(/\s+/g, " ")}`);
  const ink0 = await inkOf(p), h0 = await hashOf(p);
  check(ink0 > 3000, `canvas 3D có nét vẽ (${ink0} điểm ảnh)`);
  // kéo xoay -> hình đổi
  await p.locator('[data-testid="fc3-canvas"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const box = await p.locator('[data-testid="fc3-canvas"]').boundingBox();
  const top = await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('data-testid') ?? document.elementFromPoint(x, y)?.tagName, [box.x + box.width / 2, box.y + box.height / 2]);
  check(top === 'fc3-canvas', `canvas nhận được con trỏ ở giữa (phần tử trên cùng: ${top})`);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 30, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400);
  check((await hashOf(p)) !== h0, "kéo chuột xoay làm đổi hình");
  await p.locator('[data-testid="fc3-reset"]').click(); await p.waitForTimeout(400);
  check((await hashOf(p)) === h0, "Đặt lại trả về đúng hình ban đầu");
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(300);
  console.log(`  tip: ${(await p.locator('[data-testid="fc3-tip"]').innerText()).slice(0, 120)}`);
  await p.locator('[data-testid="fc3-mode-volume"]').click(); await p.waitForTimeout(800);
  check(await p.locator('[data-testid="fc3-table"] tbody tr').count() === 26, "chế độ Khối lượng theo giá: bảng số 26 hàng");
  check((await inkOf(p)) > 3000, "bề mặt khối lượng có nét vẽ");
  console.log(`  C(volume): ${(await p.locator('[data-testid="fc3-summary"]').innerText()).replace(/\s+/g, " ")}`);
  if (OUT) { await p.evaluate(() => document.querySelector('[data-testid="fc3-canvas"]')?.scrollIntoView({ block: "center" })); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `flow-v3-surface-volume-${T}.png`) }).catch(() => {}); }
  await p.locator('[data-testid="fc3-mode-rv"]').click(); await p.waitForTimeout(600);
  const minFs = await p.evaluate(() => { let m = 99; const root = document.querySelector('[data-testid="flow-center-v3"]'); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || el.closest("canvas, script, style, [hidden], details:not([open]) > :not(summary)")) continue; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") continue; m = Math.min(m, parseFloat(cs.fontSize)); } return m; });
  check(minFs >= 11, `cỡ chữ DOM nhỏ nhất ≥ 11px (${minFs}px)`);
  check(await p.evaluate(() => { const r = document.querySelector('[data-testid="flow-center-v3"]'); return r.scrollWidth <= r.clientWidth + 2; }), "không tràn ngang (desktop)");
  if (OUT) { await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="flow"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; }); const bb = await panel.boundingBox(); if (bb) { await p.setViewportSize({ width: 1920, height: Math.min(7000, Math.ceil(bb.height) + 300) }); await panel.screenshot({ path: path.join(OUT, `flow-v3-panel-${T}.png`) }).catch(() => {}); await p.setViewportSize({ width: 1920, height: 1080 }); } }
  await ctx.close();
}
{
  const ctx = await newCtx(browser, FORCE ? { flowCenterV3: true, taFlowCenter: true } : null, { width: 390, height: 844 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  console.log("\n--- điện thoại 390px ---");
  await open(p, "HPG").catch(() => {});
  if (await p.locator('[data-testid="flow-center-v3"]').count()) {
    check(await p.evaluate(() => { const r = document.querySelector('[data-testid="flow-center-v3"]'); return r.scrollWidth - r.clientWidth <= 2; }), "390px: không tràn ngang");
    const h = await p.evaluate(() => document.querySelector('[data-testid="fc3-canvas"]')?.getBoundingClientRect().height ?? 0);
    check(h >= 200 && h <= 300, `390px: canvas cao ~240px (${Math.round(h)}px)`);
  } else console.log("  (bỏ qua: dock Dòng tiền trên điện thoại cần thao tác khác)");
  await ctx.close();
}
if (FORCE) {
  const ctx = await newCtx(browser, { flowCenterV3: false, taFlowCenter: true }, { width: 1600, height: 900 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, "HPG"); await p.waitForTimeout(3500);
  console.log("\n--- cờ v3 tắt ---");
  check(await p.locator('[data-testid="flow-center-v3"]').count() === 0 && await p.locator('[data-testid="flow-center"]').count() === 1, "cờ tắt: Trung tâm Dòng tiền cũ còn nguyên, không có v3");
  await ctx.close();
}
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
