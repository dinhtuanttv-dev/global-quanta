// Radar dẫn dắt ngành A-r1 (docs/radar-a). Ba chế độ:
//   SECTOR_RADAR=1 + RADAR_DOC=<tệp>: /features báo sectorRadar:true; /sector-radar trả tài liệu do CHÍNH createRadarService dựng
//                   (vd. trên chuỗi /ta-series thật đã tải bằng scripts/radar-a-validate.mjs fetch).
//   SECTOR_RADAR=0: công tắc tắt -> tab Ngành phải y như main (không có tab con "Radar dẫn dắt").
//   E2E_REAL=1: không giả gì — kiểm bản prod với Gateway thật (cần FEATURE_SECTOR_RADAR=1 trên Gateway).
// Chạy: E2E_FAKE_SESSION=1 SECTOR_RADAR=1|0 [RADAR_DOC=doc.json] node scripts/e2e/sector-radar.e2e.mjs <URL bản dựng> [thư mục ảnh]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
import fs from "node:fs";

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const ON = process.env.SECTOR_RADAR === "1";
const REAL = process.env.E2E_REAL === "1";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }
const DOC = ON && !REAL ? JSON.parse(fs.readFileSync(process.env.RADAR_DOC ?? "", "utf8")) : null;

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
    if (!REAL && /\/api\/market\/features(\?|$)/.test(url)) return json({ cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, stockGroups: false, sectorRadar: ON });
    if (!REAL && /\/api\/market\/sector-radar(\?|$)/.test(url)) return ON ? json(DOC) : json({ error: "tắt", disabled: true }, 404);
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
  const tab = p.locator('[data-testid="nganh-view-radar"]');
  if (!ON) {
    check((await tab.count()) === 0, `${tag}: công tắc tắt -> không có tab con Radar dẫn dắt`);
    check((await p.locator('[data-testid="nganh-subtabs"] [data-testid^="nganh-view-"]').count()) === (REAL ? 3 : 2), `${tag}: số tab con như main`);
  } else {
    await tab.waitFor({ timeout: 30_000 }).catch(() => {});
    check((await tab.count()) === 1, `${tag}: công tắc bật -> có tab con Radar dẫn dắt`);
    await tab.click();
    await p.locator('[data-testid="sector-radar"]').waitFor({ timeout: 120_000 });
    check(((await p.locator('[data-testid="ra-evidence"]').textContent()) ?? "").includes("Mô tả, chưa kiểm định"), `${tag}: nhãn Mô tả, chưa kiểm định`);
    const secs = await p.locator('[data-testid="ra-sectors"] tbody tr').count();
    check(secs >= 8, `${tag}: bảng ngành có ${secs} ngành (≥ 8)`);
    const rows = await p.locator('[data-testid="ra-rows"] tbody tr.sg-row').count();
    check(rows === 40, `${tag}: bảng mã trang đầu 40 dòng (có ${rows})`);
    const first = p.locator('[data-testid="ra-rows"] tbody tr.sg-row').first();
    const t = (await first.getAttribute("data-testid")).replace("ra-row-", "");
    await first.click();
    const det = p.locator(`[data-testid="ra-detail-${t}"]`);
    const txt = (await det.textContent()) ?? "";
    check(txt.includes("Thành phần điểm A1") && txt.includes("Bằng chứng ngược chiều"), `${tag}: chi tiết ${t} có thành phần + bằng chứng ngược chiều`);
    await first.click();
    const sec1 = p.locator('[data-testid="ra-sectors"] tbody tr').first();
    await sec1.click();
    const filtered = await p.locator('[data-testid="ra-rows"] tbody tr.sg-row').count();
    check(filtered >= 1 && filtered < rows, `${tag}: lọc ngành đầu bảng còn ${filtered} mã`);
    await p.locator('[data-testid="ra-clear-sector"]').click();
    await p.locator('[data-testid="ra-filter-leader"]').click();
    const leaders = await p.locator('[data-testid="ra-rows"] tbody tr.sg-row').count();
    check(leaders >= 1, `${tag}: lọc Dẫn dắt ngành còn ${leaders} mã`);
    check((await p.locator('[data-testid="ra-book"] .sg-chip').count()) >= 10, `${tag}: danh mục có ≥ 10 mã`);
    check((await p.locator('[data-testid="ra-gate-G7"]').count()) === 1, `${tag}: sổ có đủ G1–G7`);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 2, `${tag}: trang không tràn ngang (lệch ${overflow}px)`);
  }
  if (OUT && ON) { await p.locator('[data-testid="sector-radar"]').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollTo(0, 0)); }
  if (OUT) await p.screenshot({ path: path.join(OUT, `sector-radar-${ON ? "on" : "off"}-${tag}.png`), fullPage: false });
  check(errs.length === 0, `${tag}: không lỗi trang${errs.length ? ` (${errs.join(" | ").slice(0, 200)})` : ""}`);
  await ctx.close();
}
await run({ width: 1440, height: 900 }, "desktop");
await run({ width: 390, height: 844 }, "mobile");
await browser.close();
console.log(fails.length ? `\n✖ ${fails.length} lỗi` : "\n✔ Tất cả đạt");
process.exit(fails.length ? 1 : 0);
