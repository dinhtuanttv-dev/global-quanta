// T-235 PR 5 — Bản tin tổng hợp (tab Kỹ thuật · bảng chi tiết · Tổng quan) trên bản dựng thật, desktop + di động.
// Kiểm: (1) desktop: dòng đầu, 3 chip, dòng đếm "độ phủ n/3", 4 khối, không "Tin cậy %", không thẻ ov-* cũ, 0 lỗi trang;
// (2) cờ con taBriefAutoload tắt -> Bản tin không gọi /structure3, /scanner/:sym/volume, /research/:sym;
// (3) cờ con bật -> gọi /structure3 + /volume sau debounce, KHÔNG gọi /research (làm Gateway đứng ~3 giây, #814), hiện dòng Gateway; đổi mã nhanh -> chỉ mã cuối được nạp;
// (4) di động 390×844: Bản tin trong sheet "Thêm", không dính đầu bảng; (5) đo thời gian từ đổi mã tới dòng đầu đúng mã mới.
// Gateway production thật cho dữ liệu; chỉ /api/market/features (taBrief, taBriefAutoload) là giả.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/ta-brief.e2e.mjs <URL bản dựng> [mã] [mã 2]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const SYM = (process.argv[3] || "VRE").toUpperCase();
const SYM2 = (process.argv[4] || "FPT").toUpperCase();
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts|note-pins))/;
const BANNED = /xác suất|tỷ lệ thắng|tỉ lệ thắng|chắc chắn|nên mua|nên bán|mua vào|bán ra|khuyến nghị|điểm mua|điểm bán|tin cậy|%\s*thắng/i;
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1"); process.exit(2); }

const results = [];
const check = (tag, ok, msg) => { results.push(ok); console.log(`${ok ? "✔" : "✘"} [${tag}] ${msg}`); };
const SRC = { s3: /\/api\/market\/structure3\/([A-Z0-9]+)/, vol: /\/api\/market\/scanner\/([A-Z0-9]+)\/volume/, res: /\/api\/market\/research\/([A-Z0-9]+)(\?|$)/ };

async function open(browser, { autoload, mobile = false }) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
  const hits = { s3: [], vol: [], res: [] }; // chỉ GET, không gồm preflight OPTIONS
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    const json = (status, body) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors }); // preflight không tính
    for (const [k, re] of Object.entries(SRC)) { const m = url.match(re); if (m) hits[k].push({ sym: m[1], at: Date.now() }); }
    if (USER.test(url) || req.method() !== "GET") return json(404, {});
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (/\/api\/market\/features(\?|$)/.test(url) && r.ok()) return json(200, { ...(await r.json()), taBrief: true, taBriefAutoload: autoload });
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-chart"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  await p.waitForTimeout(3000);
  return { ctx, p, hits, errs };
}
async function setSym(p, sym) {
  const box = p.locator('input[placeholder^="Đổi mã"]:visible').first();
  await box.fill(sym); await box.press("Enter");
}
/** ms từ Enter tới khi dòng đầu Bản tin ghi đúng mã mới. */
async function timeTo(p, sym) {
  const t0 = Date.now();
  await setSym(p, sym);
  await p.waitForFunction((s) => (document.querySelector('[data-testid="tb-headline"]')?.textContent ?? "").startsWith(s + " ·"), sym, { timeout: 60_000 });
  return Date.now() - t0;
}
const text = (p, id) => p.locator(`[data-testid="${id}"]`).first().textContent().catch(() => "");

const browser = await chromium.launch();

// (1) + (2) + (5) desktop, cờ con tắt
{
  const { ctx, p, hits, errs } = await open(browser, { autoload: false });
  await p.locator('[data-inspector-tab="overview"]').click().catch(() => {});
  const ms1 = await timeTo(p, SYM);
  await p.waitForTimeout(3000);
  const root = p.locator('[data-testid="inspector-brief"]').first();
  const all = (await root.textContent()) ?? "";
  check("desktop", (await p.locator('[data-testid="inspector-brief"]').count()) === 1 && (await p.locator('[data-testid="inspector-overview"]').count()) === 0, "Bản tin hiện, bảng cũ không còn");
  check("desktop", (await root.locator(".tb-chip").count()) === 3, "3 chip tầng 1");
  check("desktop", /nhóm hướng lên · \d hướng xuống · \d trung tính/.test(all) && /độ phủ \d\/3 nguồn/.test(all), `dòng đếm: ${(await text(p, "tb-count")).trim()}`);
  check("desktop", ["tb-sec-structure", "tb-sec-pricevol", "tb-sec-pattern", "tb-sec-levels"].every(Boolean) && (await Promise.all(["tb-sec-structure", "tb-sec-pricevol", "tb-sec-pattern", "tb-sec-levels"].map((id) => p.locator(`[data-testid="${id}"]`).count()))).every((n) => n === 1), "đủ 4 khối");
  check("desktop", !BANNED.test(all) && (await p.locator('[data-testid^="ov-"]').count()) === 0, "không cụm cấm / Tin cậy %, không thẻ ov-* cũ");
  const before = hits.vol.length + hits.res.length;
  await p.waitForTimeout(2000);
  check("tắt", hits.vol.filter((h) => h.sym === SYM).length === 0 && hits.res.filter((h) => h.sym === SYM).length === 0 && before === hits.vol.length + hits.res.length, `không gọi /volume, /research (s3=${hits.s3.length} do lớp MTF nếu bật)`);
  check("tắt", (await p.locator('[data-testid="tb-gw-flow"]').count()) === 0, "không có dòng Gateway");
  const ms2 = await timeTo(p, SYM2);
  check("đo", true, `đổi mã -> dòng đầu đúng mã: ${SYM} ${ms1} ms, ${SYM2} ${ms2} ms (gồm tải nến từ Gateway)`);
  check("desktop", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

// (3) desktop, cờ con bật
{
  const { ctx, p, hits, errs } = await open(browser, { autoload: true });
  await p.locator('[data-inspector-tab="overview"]').click().catch(() => {});
  await timeTo(p, SYM);
  await p.locator('[data-testid="tb-gw-flow"]').first().waitFor({ timeout: 30_000 }).catch(() => {});
  await p.waitForFunction(() => !/đang tải/.test(document.querySelector('[data-testid="tb-gw-flow"]')?.textContent ?? "đang tải"), null, { timeout: 30_000 }).catch(() => {});
  check("bật", hits.vol.some((h) => h.sym === SYM) && hits.s3.some((h) => h.sym === SYM), `gọi /structure3 + /volume cho ${SYM} (s3 ${hits.s3.length}, vol ${hits.vol.length})`);
  check("bật", hits.res.length === 0, `không gọi /research (${hits.res.length})`);
  const gs = (await text(p, "tb-gw-structure")) ?? "", gf = (await text(p, "tb-gw-flow")) ?? "";
  check("bật", /^Gateway MTF: /.test(gs) && /^Dòng tiền \(Gateway\)/.test(gf), `dòng Gateway: "${gs}" | "${gf}"`);
  check("bật", !BANNED.test(((await p.locator('[data-testid="inspector-brief"]').first().textContent()) ?? "")), "không cụm cấm khi có dòng Gateway");
  // đổi mã nhanh: 3 mã trong ~300 ms -> chỉ mã cuối được Bản tin nạp
  const mark = hits.vol.length;
  for (const s of ["HPG", "MWG"]) { await setSym(p, s); await p.waitForTimeout(120); }
  await setSym(p, SYM2);
  await p.waitForTimeout(4000);
  const syms = [...new Set(hits.vol.slice(mark).map((h) => h.sym))];
  check("bật", syms.length === 1 && syms[0] === SYM2, `đổi mã nhanh: /volume chỉ cho ${syms.join(", ") || "(không có)"}`);
  check("bật", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

// (4) di động
{
  const { ctx, p, errs } = await open(browser, { autoload: false, mobile: true });
  await setSym(p, SYM).catch(() => {});
  await p.waitForTimeout(5000);
  await p.locator('[data-testid="mobile-more"]').click();
  const sheet = p.locator('[data-testid="sheet-more"]');
  await sheet.locator('[data-testid="inspector-brief"]').waitFor({ timeout: 30_000 }).catch(() => {});
  const head = sheet.locator('[data-testid="tb-headline"]');
  check("di động", (await head.count()) === 1 && !((await head.getAttribute("class")) ?? "").includes("tb-sticky"), "Bản tin trong sheet Thêm, không dính đầu bảng");
  const w = await sheet.locator('[data-testid="inspector-brief"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  check("di động", w.sw <= w.cw + 1, `không tràn ngang (scroll ${w.sw} / client ${w.cw})`);
  await p.screenshot({ path: process.env.E2E_SHOT ?? "ta-brief-mobile.png" }).catch(() => {});
  check("di động", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

await browser.close();
const bad = results.filter((x) => !x).length;
console.log(`\n${results.length - bad}/${results.length} đạt`);
process.exit(bad ? 1 : 0);
