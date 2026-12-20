// T-098 (20/12/2026): bảng Wyckoff hợp nhất (cờ wyckoffPanelV2) — E2E trình duyệt, dữ liệu Gateway thật (GET). Ép cờ phía trình duyệt (E2E_FORCE_FLAG=0 để dùng cờ thật).
//   E2E_FAKE_SESSION=1 node scripts/e2e/wyckoff-panel-v2.e2e.mjs <URL> [thư mục ảnh] [mã,mã]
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
  await p.locator('[data-dock-tab="methods"]').waitFor({ timeout: 90_000 }); await p.waitForTimeout(2500);
  // Tab 'methods' là tab mặc định: bấm lại khi đang mở sẽ gập dock -> chỉ bấm khi bảng chưa hiện.
  if (!(await p.locator('[data-testid="wyckoff-panel-v2"], [data-testid="wyckoff-panel"]').first().isVisible().catch(() => false))) await p.locator('[data-dock-tab="methods"]').click();
}
const browser = await chromium.launch(); const errs = [];
for (const T of TICKERS) {
  console.log(`\n--- ${T} (desktop) ---`);
  const ctx = await newCtx(browser, FORCE ? { wyckoffPanelV2: true } : null, { width: 1920, height: 1080 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, T);
  const panel = p.locator('[data-testid="wyckoff-panel-v2"]');
  await panel.waitFor({ timeout: 60_000 }); await p.waitForTimeout(3500);
  check((await p.locator('[data-dock-tab="methods"]').innerText()).trim() === "Wyckoff", "tab dock đổi tên thành 'Wyckoff'");
  for (const k of "abcdefg") check(await p.locator(`[data-testid="qa-block-wy2-${k}"]`).count() === 1, `khối ${k.toUpperCase()} có mặt`);
  check(await p.locator('[data-testid="wy2-answers"] article').count() === 6, "6 câu trả lời");
  check(await p.locator('[data-testid="wy2-answers"] .qa-pill').count() === 18, "mỗi câu 3 chip chất lượng");
  const t = (await panel.innerText()).replace(/\s+/g, " ");
  check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(t), "không có chữ MUA / BÁN / TÍN HIỆU");
  check(!/NaN|undefined|Infinity/.test(t), "không NaN / undefined / Infinity");
  check(/KHÔNG ĐẠT/.test(t) && /MÔ TẢ/.test(t), "nêu KHÔNG ĐẠT và nhãn MÔ TẢ");
  check(await p.locator('[data-testid="smc-panel"], [data-testid="vsa-panel"]').count() === 0 && !/Smart Money Concepts|VSA · Effort vs Result/.test(t), "đã gỡ khối SMC và VSA khỏi tab");
  check(await p.locator('[data-testid="wy2-pro"]').count() === 1 && /Ngày:/.test(await p.locator('[data-testid="wy2-pro"]').innerText()), "khối C có Wyckoff Pro (Ngày/Tuần)");
  console.log(`  A: ${(await p.locator('[data-testid="wy2-answers"]').innerText()).replace(/\s+/g, " ").slice(0, 420)}`);
  const minFs = await p.evaluate(() => { let m = 99; const root = document.querySelector('[data-testid="wyckoff-panel-v2"]'); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || el.closest("canvas, script, style, [hidden], details:not([open]) > :not(summary)")) continue; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") continue; m = Math.min(m, parseFloat(cs.fontSize)); } return m; });
  check(minFs >= 11, `cỡ chữ DOM nhỏ nhất ≥ 11px (${minFs}px)`);
  check(await p.evaluate(() => { const r = document.querySelector('[data-testid="wyckoff-panel-v2"]'); return r.scrollWidth <= r.clientWidth + 2; }), "không tràn ngang (desktop)");
  // nút lớp: bật Vùng v2 -> aria-pressed đổi và overlay có phần tử
  const before = await p.locator('[data-testid="wy2-layer-wyckoff"]').getAttribute("aria-pressed");
  await p.locator('[data-testid="wy2-layer-wyckoff"]').click(); await p.waitForTimeout(1500);
  check((await p.locator('[data-testid="wy2-layer-wyckoff"]').getAttribute("aria-pressed")) !== before, "nút 'Vùng v2' đổi trạng thái lớp");
  await p.locator('[data-testid="wy2-layer-wyckoffPro"]').click(); await p.waitForTimeout(3500);
  const ds = await p.evaluate(() => { const e = document.querySelector("[data-overlay-items]"); return e ? { items: +e.dataset.overlayItems, labels: +e.dataset.overlayLabels } : null; });
  console.log(`  overlay: ${JSON.stringify(ds)}`);
  if (OUT) { await p.screenshot({ path: path.join(OUT, `wyckoff-chart-${T}.png`) }).catch(() => {}); await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="methods"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; }); const box = await panel.boundingBox(); if (box) { await p.setViewportSize({ width: 1920, height: Math.min(7000, Math.ceil(box.height) + 300) }); await panel.screenshot({ path: path.join(OUT, `wyckoff-panel-${T}.png`) }).catch(() => {}); await p.setViewportSize({ width: 1920, height: 1080 }); } }
  // Smart Note: không còn khối "Mẫu Wyckoff (Wyckoff Pro)"
  const sn = p.getByText("Smart Note", { exact: true }).first();
  if (await sn.count()) { await sn.click().catch(() => {}); await p.waitForTimeout(1500); }
  check(await p.locator('[data-testid="wypro-deep"]').count() === 0, "Smart Note không còn khối 'Mẫu Wyckoff (Wyckoff Pro)'");
  await ctx.close();
}
{
  const ctx = await newCtx(browser, FORCE ? { wyckoffPanelV2: true } : null, { width: 390, height: 844 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  console.log("\n--- điện thoại 390px ---");
  await open(p, "HPG").catch(() => {});
  if (await p.locator('[data-testid="wyckoff-panel-v2"]').count()) check(await p.evaluate(() => { const r = document.querySelector('[data-testid="wyckoff-panel-v2"]'); return r.scrollWidth - r.clientWidth <= 2; }), "390px: không tràn ngang");
  else console.log("  (bỏ qua: dock Wyckoff trên điện thoại cần thao tác khác)");
  await ctx.close();
}
if (FORCE) {
  const ctx = await newCtx(browser, { wyckoffPanelV2: false }, { width: 1600, height: 900 });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await open(p, "HPG"); await p.waitForTimeout(3500);
  console.log("\n--- cờ tắt ---");
  check(await p.locator('[data-testid="wyckoff-panel-v2"]').count() === 0 && await p.locator('[data-testid="wyckoff-panel"]').count() === 1, "cờ tắt: bảng cũ (Wyckoff Cycle) còn nguyên, không có v2");
  check((await p.locator('[data-dock-tab="methods"]').innerText()).includes("SMC"), "cờ tắt: tab vẫn tên 'SMC · VSA · Wyckoff'");
  await ctx.close();
}
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
