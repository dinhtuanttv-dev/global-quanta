// T-075 (20/12/2026): Trung tâm Thời gian (FEATURE_TIME_CENTER) — E2E trình duyệt trên bản dựng + đo RSS/heap Gateway khi mở tab.
// Dữ liệu Gateway thật (GET); mọi route tài khoản / ghi bị chặn như các E2E khác. Chạy:
//   E2E_FAKE_SESSION=1 node scripts/e2e/time-center.e2e.mjs <URL> [thư mục ảnh] [mã,mã,...]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "https://dinhtuan-ck.vercel.app";
const OUT = process.argv[3] || null;
const TICKERS = (process.argv[4] || "HPG,FPT,VNM").toUpperCase().split(",");
const GWH = "https://gateway-production-1da0.up.railway.app";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }
const V2 = process.env.E2E_V2 === "1";
const CONTROL = process.env.E2E_CONTROL === "1"; // đối chứng: mở Price Action thay vì Thời gian (cùng mã, cùng thao tác)
const log = [];
const mem = async () => { try { const h = (await (await fetch(`${GWH}/health`)).json()).memory ?? {}; const m = { rss: h.rssMb ?? null, heap: h.heapUsedMb ?? null }; if (m.rss != null) log.push({ t: Date.now(), ...m }); return m; } catch { return { rss: null, heap: null }; } };
const sampler = setInterval(() => { mem(); }, 2000);
const stat = (a) => a.length ? `min ${Math.min(...a.map((x) => x.rss))} / max ${Math.max(...a.map((x) => x.rss))} MB (heap max ${Math.max(...a.map((x) => x.heap))}), n=${a.length}` : "không có mẫu";

await new Promise((r) => setTimeout(r, 20_000)); // 20 giây nền trước khi mở trình duyệt
const m0 = await mem();
const tBrowser = Date.now();
const baseline = log.slice();
console.log(`Gateway trước: RSS ${m0.rss} MB, heap ${m0.heap} MB`);
const feat = await (await fetch(`${GWH}/api/market/features`)).json();
check(feat.timeCenter === true, "Gateway báo timeCenter=true");
if (V2) console.log("E2E_V2=1: ép timeCenterV2=true trong trình duyệt");

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.addInitScript(() => {
  localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
});
let gwReq = 0;
await ctx.route(GW, async (route) => {
  const req = route.request(), url = req.url();
  const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  // E2E_V2=1: ép công tắc timeCenterV2 ở phía trình duyệt (Gateway production chưa bật) để thử giao diện nâng cấp trên dữ liệu thật.
  if (V2 && /\/api\/market\/features(\?|$)/.test(url)) {
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); const j = await r.json(); return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ ...j, timeCenter: true, timeCenterV2: true }) }); } catch { /* rơi xuống nhánh dưới */ }
  }
  if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
  gwReq++;
  try {
    const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
    await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
  } catch { await route.abort().catch(() => {}); }
});
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
const input = p.locator('[data-testid="ta-ticker-selector"] input').first();
await input.waitFor({ timeout: 90_000 });
const peak = { rss: m0.rss ?? 0, heap: m0.heap ?? 0 };
const sample = async () => { const m = await mem(); if (m.rss) { peak.rss = Math.max(peak.rss, m.rss); peak.heap = Math.max(peak.heap, m.heap); } return m; };

for (const [i, T] of TICKERS.entries()) {
  console.log(`\n--- ${T} ---`);
  await input.fill(T); await input.press("Enter");
  await p.locator('[data-dock-tab="structure"]').waitFor({ timeout: 90_000 });
  await p.waitForTimeout(2500);
  const tabs = await p.evaluate(() => [...document.querySelectorAll("[data-dock-tab]")].map((e) => `${e.getAttribute("data-dock-tab")}:${e.textContent?.trim()}`));
  if (i === 0) {
    check(tabs.map((t) => t.split(":")[0]).join(",") === "structure,elliott,methods,flow,priceaction,time,log", `thứ tự tab dock (${tabs.join(" | ")})`);
    check(!tabs.some((t) => /Backtest/i.test(t)), "không còn nút Backtest");
  }
  const before = gwReq;
  await p.locator(CONTROL ? '[data-dock-tab="priceaction"]' : '[data-dock-tab="time"]').click();
  if (CONTROL) { await p.waitForTimeout(6000); continue; }
  await p.locator('[data-testid="time-center-panel"]').waitFor({ timeout: 60_000 });
  await p.waitForTimeout(4000);
  const m1 = await sample();
  console.log(`  Gateway sau khi mở: RSS ${m1.rss} MB, heap ${m1.heap} MB; ${gwReq - before} yêu cầu Gateway`);
  console.log(`  phiên bản giao diện: ${(await p.locator("[data-testid=time-center-panel]").first().getAttribute("data-time-version")) ?? "1"}`);
  if (V2) {
    check(await p.locator('[data-time-version="2"]').count() === 1, "giao diện v2 đang hiển thị");
    check(await p.locator('[data-testid="time-v2-nav"]').count() === 1, "có thanh neo A–H");
    const hm = await p.locator('[data-testid="time-v2-heatmap"]').count();
    console.log(`  heatmap tháng × năm: ${hm ? "có" : "chưa có (chuỗi dài chưa qua đối chiếu / chưa tải)"}`);
    check(hm === 1, "heatmap tháng × năm hiện (đã có chuỗi dài)");
    const ans = (await p.locator('[data-testid="time-block-a"]').innerText()).replace(/\s+/g, " ").slice(0, 600);
    console.log(`  khối A: ${ans}`);
  }
  for (const b of "abcdefgh") check(await p.locator(`[data-testid="time-block-${b}"]`).count() === 1, `khối ${b.toUpperCase()} có mặt`);
  check((await p.locator('[data-testid="backtest-panel"]').count()) === 0, "không có backtest-panel");
  const txt = (await p.locator('[data-testid="time-center-panel"]').innerText()).replace(/\s+/g, " ");
  check(/Mô tả, chưa kiểm định/.test(txt), "có nhãn 'Mô tả, chưa kiểm định'");
  check(!/Backtest/i.test(txt), "nội dung không nhắc Backtest");
  check(!/NaN|undefined|Infinity/.test(txt), "không có NaN / undefined / Infinity trong chữ");
  const canvas = p.locator('[data-testid="time-space-canvas"]').first();
  if (await canvas.count()) {
    await canvas.scrollIntoViewIfNeeded();
    const s0 = await canvas.screenshot();
    const bb = await canvas.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 160, bb.y + bb.height / 2 + 50, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(400);
    const s1 = await canvas.screenshot();
    check(!s0.equals(s1), "kéo chuột xoay được mô phỏng 3D (ảnh đổi)");
    const dark = (await canvas.screenshot()).length > 4000;
    check(dark, "canvas 3D có nội dung vẽ");
    check((await p.locator('[data-testid="time-space-table"]').count()) >= 1, "có bảng số liệu tương đương");
    if (OUT) await canvas.screenshot({ path: path.join(OUT, `time-3d-${T}.png`) });
  } else {
    const empty = await p.locator('[data-testid="time-space-empty"]').count();
    check(empty > 0, "không canvas thì phải có thông báo thiếu dữ liệu");
  }
  if (OUT) { await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="time"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; });
    const el = p.locator('[data-testid="time-center-panel"]'); const box = await el.boundingBox();
    if (box) { await p.setViewportSize({ width: 1920, height: Math.min(6000, Math.ceil(box.height) + 200) }); await el.screenshot({ path: path.join(OUT, `time-center-${T}.png`) }).catch(() => {}); await p.setViewportSize({ width: 1920, height: 1080 }); } }
  // rời tab: không lỗi, về Price Action
  await p.locator('[data-dock-tab="priceaction"]').click(); await p.waitForTimeout(800);
}
// Tải lại trang: lựa chọn dock 'time' phải còn đọc được (localStorage) và vẫn mở đúng tab
await p.locator('[data-dock-tab="time"]').click();
await p.waitForTimeout(1500);
await p.reload({ waitUntil: "domcontentloaded" });
await p.locator('[data-dock-tab="time"]').waitFor({ timeout: 90_000 });
check(true, "sau tải lại vẫn có tab Thời gian");
await p.waitForTimeout(3000);
const m2 = await sample();
console.log(`\nGateway sau cùng: RSS ${m2.rss} MB, heap ${m2.heap} MB; đỉnh khi test: RSS ${peak.rss} MB, heap ${peak.heap} MB (trước: ${m0.rss}/${m0.heap})`);
clearInterval(sampler);
console.log(`nền (20 s trước khi mở trình duyệt): ${stat(baseline)}`);
console.log(`trong lúc chạy ${CONTROL ? "ĐỐI CHỨNG (Price Action)" : "Thời gian"}: ${stat(log.filter((x) => x.t >= tBrowser))}`);
check(log.length > 5 && peak.rss > 0, "đã lấy được mẫu RSS");
check(peak.rss < 600, `RSS đỉnh < 600 MB (${peak.rss})`);
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
