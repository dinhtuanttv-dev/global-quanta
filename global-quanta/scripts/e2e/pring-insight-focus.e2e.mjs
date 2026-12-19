// T-062..T-064 (19/12/2026): Pring Insight v2 — một mô hình mỗi lần, cấu trúc khung tuần mờ trên D, mô phỏng đầy đủ, nhãn tránh nến.
// Dữ liệu Gateway thật. E2E_LOCAL_GEOMETRY=1: thay geometry bằng backend CỤC BỘ tính trên nến thật (để xem trường mới của PR2
// trước khi railway up). Chạy:
//   E2E_FAKE_SESSION=1 [E2E_LOCAL_GEOMETRY=1] node scripts/e2e/pring-insight-focus.e2e.mjs <URL bản dựng> [thư mục ảnh] [mã]
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const { pringInsightDetail } = await import(pathToFileURL(path.resolve("backend/src/market/strategies/pring/insightTask.js")).href);
const { toMapItems, toNoteMapItems } = await import(pathToFileURL(path.resolve("backend/src/market/strategies/pring/mapItem.js")).href);
const { buildPatternNotes } = await import(pathToFileURL(path.resolve("backend/src/market/strategies/patternNotes.js")).href);

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const TICKER = (process.argv[4] || "VIC").toUpperCase();
const LOCAL = process.env.E2E_LOCAL_GEOMETRY === "1";
const GWH = "https://gateway-production-1da0.up.railway.app";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

let localDoc = null, noteDocs = {};
if (LOCAL) {
  const s = await (await fetch(`${GWH}/api/market/ta-series?ticker=${TICKER}&range=10y&limit=3000`, { headers: { origin: "https://dinhtuan-ck.vercel.app" } })).json();
  for (const id of ["camslim", "base-breakout", "ihs"]) { const r = await fetch(`${GWH}/api/market/strategies/${id}`, { headers: { origin: "https://dinhtuan-ck.vercel.app" } }); if (r.ok) noteDocs[id] = await r.json(); } // kết quả quét thật hiện hành
  localDoc = pringInsightDetail(TICKER, { bars: s.bars, priceBasis: s.priceBasis }, { v2: true });
  const g = localDoc?.geometry;
  console.log(`geometry cục bộ: ${s.bars?.length} nến, dataAsOf ${g?.dataAsOf}; ${g?.patterns.map((p) => `${p.kind}:${p.label}${p.apexDate ? " apex" : ""}${p.targetsHitAfter?.length ? ` ✓${p.targetsHitAfter.length}` : ""}`).join(" | ")}`);
  console.log(`tuần: ${localDoc?.weekly?.geometry?.patterns.map((p) => `${p.kind}:${p.label}`).join(" | ")}`);
}

const browser = await chromium.launch();
async function run(viewport, tag) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (localDoc && url.includes(`/api/market/pring/insight/${TICKER}`)) {
        const doc = await r.json();
        doc.geometry = localDoc.geometry;
        if (doc.weekly && localDoc.weekly) doc.weekly.geometry = localDoc.weekly.geometry;
        if (process.env.E2E_MAP === "1") doc.map = { v: 1, items: [...toMapItems(localDoc.geometry, { tf: "D" }), ...toMapItems(localDoc.weekly?.geometry, { tf: "W" }), ...toNoteMapItems(buildPatternNotes(TICKER, { docs: noteDocs }).models, { asOf: localDoc.geometry?.dataAsOf })] }; // T-066 PR4: như Gateway bật FEATURE_INSIGHT_MAP
        return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(doc) });
      }
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const input = p.locator('[data-testid="ta-ticker-selector"] input').first();
  await input.waitFor({ timeout: 90_000 });
  await input.fill(TICKER); await input.press("Enter");
  await p.waitForTimeout(3000);
  console.log(`${tag}: tab bảng bên = ${(await p.evaluate(() => [...document.querySelectorAll("[data-inspector-tab]")].map((e) => e.getAttribute("data-inspector-tab")).join(","))) || "(không có)"}`);
  if (!(await p.locator("[data-inspector-tab]").count())) { await p.locator('[data-testid="inspector-btn"]').first().click().catch(() => {}); await p.waitForTimeout(800); } // màn hẹp: bảng bên đóng sẵn
  const notesTab = p.locator('[data-inspector-tab="notes"]');
  if (await notesTab.count()) await notesTab.first().click();
  const block = p.locator('[data-testid="pring-insight"]').first();
  await block.waitFor({ timeout: 90_000 }).catch(() => {});
  check(await block.count() > 0, `${tag}: khối Pring Insight hiện`);
  const show = p.locator('[data-testid="pring-view-pattern"]').first();
  check(await show.count() > 0, `${tag}: có nút chế độ Mô hình`);
  if (await show.count()) { await show.scrollIntoViewIfNeeded().catch(() => {}); await show.click(); }
  await p.waitForTimeout(2500);
  const structure = await p.locator('[data-testid="pring-structure"]').first().textContent().catch(() => null);
  console.log(`${tag} D cấu trúc tuần: ${structure?.replace(/\s+/g, " ").slice(0, 160) ?? "(không có)"}`);
  const main = await p.locator('[data-testid="pring-main"]').first().textContent().catch(() => null);
  console.log(`${tag} D thẻ chính: ${main?.replace(/\s+/g, " ").slice(0, 200) ?? "(không có)"}`);
  if (OUT) await p.screenshot({ path: path.join(OUT, `pring-${TICKER}-${tag}-D.png`) });
  // Khung tuần
  const tfBtn = p.locator('[data-testid="tf-menu-btn"]').first();
  if (await tfBtn.count()) {
    await tfBtn.click(); await p.locator('[data-tf="W"]').first().click(); await p.waitForTimeout(3000);
    if (await show.count()) { await show.scrollIntoViewIfNeeded().catch(() => {}); await show.click().catch(() => {}); await p.waitForTimeout(2000); }
    if (OUT) await p.screenshot({ path: path.join(OUT, `pring-${TICKER}-${tag}-W.png`) });
  }
  check(!errs.length, `${tag}: không lỗi trang${errs.length ? ` (${errs.slice(0, 2).join(" | ")})` : ""}`);
  await ctx.close();
}
await run({ width: 1920, height: 1080 }, LOCAL ? "local-desktop" : "prod-desktop");
await run({ width: 1366, height: 768 }, LOCAL ? "local-laptop" : "prod-laptop");
await browser.close();
console.log(fails.length ? `✖ ${fails.length} lỗi` : "✔ đạt");
process.exit(fails.length ? 1 : 0);
