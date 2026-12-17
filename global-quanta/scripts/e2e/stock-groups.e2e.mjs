// Nhóm cổ phiếu NG-v1 (docs/nhom-co-phieu). Hai chế độ:
//   STOCK_GROUPS=1: /api/market/features báo stockGroups:true; /api/market/groups trả bản do CHÍNH job Gateway (createGroupService) dựng
//                   trên thị trường giả 400 mã × 330 phiên (không chạm kho thật).
//   STOCK_GROUPS=0: công tắc tắt -> tab Ngành phải y như main (không có tab con "Nhóm cổ phiếu").
//   E2E_REAL=1: không giả gì — kiểm bản prod với Gateway thật (cần FEATURE_STOCK_GROUPS=1 trên Gateway).
// Chạy: E2E_FAKE_SESSION=1 STOCK_GROUPS=1|0 node scripts/e2e/stock-groups.e2e.mjs <URL bản dựng> [thư mục ảnh]
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const { createGroupService } = await import(pathToFileURL(path.resolve("backend/src/market/groups/groupService.js")).href);

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const ON = process.env.STOCK_GROUPS === "1";
const REAL = process.env.E2E_REAL === "1";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

async function fakeDoc() {
  const N = 400, T = 330, dates = [];
  let seed = 3; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let t = 0; t < T; t++) dates.push(new Date(Date.UTC(2025, 8, 1) + Math.floor((t * 7) / 5) * 86_400_000).toISOString().slice(0, 10));
  const px = Array.from({ length: N }, (_, i) => 4_000 + (i % 200) * 400), kv = new Map();
  const store = {
    async getMarketDailyDates() { return dates; },
    async getMarketDailyByDate(d) {
      return Array.from({ length: N }, (_, i) => {
        const prev = px[i]; px[i] *= 1 + (r() - 0.5) * 0.04 + (i % 7 === 0 ? 0.002 : 0);
        const v = (0.2 + (i % 80)) * 1e9 * (0.5 + r());
        const ex = i === 1 ? (d >= "2026-12-01" ? "HOSE" : "HNX") : ["HOSE", "HNX", "UPCOM"][i % 3];
        return { symbol: `M${String(i).padStart(3, "0")}`, date: d, exchange: ex, close: px[i], closeAdj: px[i], ceiling: prev * 1.07, floor: prev * 0.93, value: v, dealValue: v * 0.04,
          foreignBuyVal: v * 0.1 * r(), foreignSellVal: v * 0.1 * r(), foreignRoom: i % 50 === 0 ? 0 : 1e7 };
      });
    },
    async getBars() { let b = 1200; return dates.map((d) => ({ date: d, close: (b *= 1 + (r() - 0.5) * 0.02) })); },
    async getKv(k) { return kv.has(k) ? { value: kv.get(k) } : null; },
    async setKv(k, v) { kv.set(k, JSON.parse(JSON.stringify(v))); },
  };
  await store.setKv("matrix:shares", { fetchedAt: "2026-12-17T09:00:00Z", map: Object.fromEntries(Array.from({ length: N }, (_, i) => [`M${String(i).padStart(3, "0")}`, 1e7 * (1 + (i % 60))])) });
  await store.setKv("sectors:icb", { levels: { 2: [{ code: "8300", en: "Banks", name: "Ngân hàng" }] }, symbols: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`M${String(i * 5).padStart(3, "0")}`, { l2: "8300" }])) });
  const g = createGroupService({ service: { store, async getIndexComponents(code) { if (code === "VN30") return { symbols: Array.from({ length: 30 }, (_, i) => `M${String(i).padStart(3, "0")}`) }; throw new Error("không có"); } }, log: { info() {} } });
  await g.jobs.buildStockGroups();
  return kv.get("groups:latest");
}
const DOC = ON && !REAL ? await fakeDoc() : null;

const browser = await chromium.launch();
async function run(viewport, tag) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
    localStorage.setItem("gq:genie:prefs", JSON.stringify({ muted: true, still: true, sound: false }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    const json = (body, status = 200) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (!REAL && /\/api\/market\/features(\?|$)/.test(url)) return json({ cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, stockGroups: ON });
    if (!REAL && /\/api\/market\/groups(\?|$)/.test(url)) return ON ? json(DOC) : json({ error: "tắt", disabled: true }, 404);
    if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-nganh`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="nganh-subtabs"]').waitFor({ timeout: 90_000 });
  await p.waitForTimeout(2500); // /features (SWR) về trước khi kết luận
  const tab = p.locator('[data-testid="nganh-view-groups"]');
  if (!ON) {
    check((await tab.count()) === 0, `${tag}: công tắc tắt -> không có tab con Nhóm cổ phiếu`);
    check((await p.locator('[data-testid="nganh-view-rrg"]').count()) === 1, `${tag}: tab Xoay vòng ngành vẫn còn`);
  } else {
    check((await tab.count()) === 1, `${tag}: công tắc bật -> có tab con Nhóm cổ phiếu`);
    await tab.click();
    await p.locator('[data-testid="stock-groups"]').waitFor({ timeout: 120_000 });
    const rows = await p.locator('[data-testid="sg-table"] tbody tr.sg-row').count();
    check(rows >= 10, `${tag}: bảng có ${rows} nhóm (≥ 10)`);
    check(((await p.locator('[data-testid="sg-evidence"]').textContent()) ?? "").includes("Mô tả, chưa kiểm định"), `${tag}: nhãn Mô tả, chưa kiểm định`);
    const first = p.locator('[data-testid="sg-table"] tbody tr.sg-row').first();
    const id = (await first.getAttribute("data-testid")).replace("sg-row-", "");
    await first.click();
    const det = p.locator(`[data-testid="sg-detail-${id}"]`);
    check((await det.count()) === 1, `${tag}: bấm dòng ${id} mở chi tiết`);
    const txt = (await det.textContent()) ?? "";
    check(txt.includes("Ủng hộ") && txt.includes("Phản biện"), `${tag}: chi tiết có Ủng hộ + Phản biện`);
    await p.locator('[data-testid="sg-scope-all"]').click();
    const rowsAll = await p.locator('[data-testid="sg-table"] tbody tr.sg-row').count();
    check(rowsAll >= rows, `${tag}: Toàn thị trường có ${rowsAll} nhóm`);
    check((await p.locator('[data-testid="sg-ledger"]').count()) === 1, `${tag}: có thẻ sổ ghi tiến NG-r1`);
    check((await p.locator('[data-testid="sg-hyp-H6"]').count()) === 1, `${tag}: sổ có đủ H1–H6`);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 2, `${tag}: trang không tràn ngang (lệch ${overflow}px; bảng cuộn trong khung riêng)`);
  }
  if (OUT) await p.screenshot({ path: path.join(OUT, `stock-groups-${ON ? "on" : "off"}-${tag}.png`), fullPage: false });
  check(errs.length === 0, `${tag}: không lỗi trang${errs.length ? ` (${errs.join(" | ").slice(0, 200)})` : ""}`);
  await ctx.close();
}
await run({ width: 1440, height: 900 }, "desktop");
await run({ width: 390, height: 844 }, "mobile");
await browser.close();
console.log(fails.length ? `\n✖ ${fails.length} lỗi` : "\n✔ Tất cả đạt");
process.exit(fails.length ? 1 : 0);
