// Tab Kỹ thuật › Chu kỳ 3D (bảng 3D theo trang mẫu, PR #540) và cột Đồng thuận ở tab con Bộ Lọc: 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/cycle3d.e2e.mjs <URL bản dựng> [thư mục ảnh] [thư mục nến thật]
//   Thư mục nến thật (tuỳ chọn): <MÃ>.json dạng { bars: [...] }. Có thì route chi tiết /api/market/cycle3d/:mã được tính NGAY TRÊN MÁY bằng mã
//   Gateway của nhánh đang thử (để thử bản Gateway chưa triển khai); không có thì đi thẳng Gateway production. Mọi API khác: GET Gateway production.
// Kiểm: tab Chu kỳ 3D tự vẽ mã đầu bảng; có lịch sử tuần (tô theo trường phái / đồng thuận); số đoạn quỹ đạo = số nến − 1; "Khớp giá";
//       phím ← đổi tuần, End về tuần mới nhất; gõ ô tìm KHÔNG gọi chi tiết cho từng chữ, Enter mới gọi; chữ trên hình đọc được (≥ 9 px thật);
//       tab Bộ Lọc có ô Đồng thuận; 0 lỗi trang; 0 tràn ngang. Phiên giả, không ghi gì lên Gateway.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const BARS = process.argv[4] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const DETAIL = /\/api\/market\/cycle3d\/([A-Z0-9]{2,10})(?:\?|$)/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

// Route chi tiết tính trên máy từ nến thật (mã Gateway của nhánh này).
let localDetail = null;
if (BARS) {
  const { createCycle3dService } = await import(pathToFileURL(path.resolve("backend/src/market/cycle3d/cycle3dService.js")).href);
  const { createStructureDisk } = await import(pathToFileURL(path.resolve("backend/src/market/structure/structureDisk.js")).href);
  const os = await import("node:os");
  const have = new Set(fs.readdirSync(BARS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)));
  const store = { async getKv() { return null; }, async setKv() {} };
  const seriesSource = { async prepare() { return async (t) => (have.has(t) ? JSON.parse(fs.readFileSync(path.join(BARS, `${t}.json`), "utf8")) : { bars: [] }); } };
  const svc = createCycle3dService({ service: { store }, features: { cong0: true, cycle3d: true }, seriesSource, log: { warn() {} },
    disk: createStructureDisk({ dir: fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-e2e-")), log: { warn() {}, info() {} } }) });
  localDetail = { have, get: (t) => svc.detail(t) };
}

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  const asked = [];
  await ctx.route(GW, async (route) => {
    const req = route.request();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization, content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    const m = DETAIL.exec(new URL(req.url()).pathname);
    if (m) asked.push(m[1]);
    if (m && localDetail?.have.has(m[1])) {
      const v = await localDetail.get(m[1]);
      return route.fulfill({ status: v ? 200 : 404, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(v ?? { error: "không đủ dữ liệu" }) });
    }
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); }
    catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));

  // 1 · Chu kỳ 3D
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=cycle3d`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="c3d-panel"]').waitFor({ timeout: 90_000 });
  const cube = p.locator('[data-testid="c3d-cube"]');
  await cube.waitFor({ timeout: 90_000 });
  const first = asked[0] ?? null;
  check(W, !!first, `tự vẽ mã đầu bảng (${first ?? "không gọi chi tiết"})`);
  check(W, (await p.locator('[data-testid="c3d-no-history"]').count()) === 0, "có lịch sử tuần (không rơi về tô theo vị trí giá)");
  const segs = await p.locator('[data-testid="c3d-seg"]').count(), candles = await p.locator('[data-testid="c3d-candle"]').count();
  check(W, candles > 40 && segs === candles - 1, `số đoạn quỹ đạo = số nến − 1 (${segs} / ${candles})`);
  check(W, (await p.locator('[data-testid="c3d-checks-badge"]').textContent())?.includes("Khớp giá"), "Kiểm tra khớp giá: Khớp giá");
  const coloured = await p.locator('[data-testid="c3d-color-cons"], [data-testid="c3d-color-weinstein"]').count();
  check(W, coloured === 2, "có nút tô theo Đồng thuận và theo Weinstein");
  // Phím
  const d0 = await p.locator('[data-testid="c3d-week-date"]').textContent();
  await p.locator('[data-testid="c3d-3d"]').focus();
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft");
  const d1 = await p.locator('[data-testid="c3d-week-date"]').textContent();
  await p.keyboard.press("End");
  const d2 = await p.locator('[data-testid="c3d-week-date"]').textContent();
  check(W, d1 !== d0 && d1?.includes("cách tuần mới nhất 2 tuần") && d2 === d0, `phím ← đổi tuần, End về tuần mới nhất (${d1?.slice(0, 60)})`);
  // Chữ trên hình: cỡ chữ thật sau khi SVG co theo bề ngang
  const minPx = await p.evaluate(() => {
    let m = Infinity;
    for (const svg of document.querySelectorAll('[data-testid="c3d-3d"], [data-testid="c3d-2d"]')) {
      const k = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      for (const t of svg.querySelectorAll("text")) m = Math.min(m, parseFloat(t.getAttribute("font-size") || "11") * k);
    }
    return Math.round(m * 10) / 10;
  });
  check(W, minPx >= 9, `cỡ chữ nhỏ nhất trên hình sau khi co: ${minPx}px (≥ 9px)`);
  // Gõ ô tìm: chưa Enter thì không gọi chi tiết
  const before = asked.length;
  const search = p.locator('[data-testid="c3d-search"]');
  await search.fill(""); await search.type("VN", { delay: 120 });
  await p.waitForTimeout(800);
  check(W, asked.length === before, `gõ ô tìm không gọi chi tiết cho từng chữ (${asked.length - before} lần)`);
  const rowsAfter = await p.locator('[data-testid="c3d-row"]').count();
  if (rowsAfter > 0) {
    await search.press("Enter");
    await p.waitForTimeout(1500);
    check(W, asked.length === before + 1 && asked[asked.length - 1].startsWith("VN"), `Enter vẽ mã khớp (${asked.slice(before).join(",") || "—"})`);
  }
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(W, over <= 1, `không tràn ngang (${over}px)`);
  if (OUT) { await cube.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, `c3d-${W}.png`), fullPage: false }); await cube.screenshot({ path: path.join(OUT, `c3d-cube-${W}.png`) }); }

  // 2 · Bộ Lọc: ô Đồng thuận trong bảng lọc
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const cell = p.locator('[data-testid="c3d-cell"]').first();
  const okCell = await cell.waitFor({ timeout: 90_000 }).then(() => true).catch(() => false);
  check(W, okCell, `tab Bộ Lọc có ô Đồng thuận (${await p.locator('[data-testid="c3d-cell"]').count()} ô)`);
  // Cột ngay sau ô Đồng thuận (ví dụ "Mô hình"): thêm cột Pha v0.4 / Đồng thuận không được ép cột này còn vài ký tự một dòng.
  const narrow = await p.evaluate(() => {
    const td = document.querySelector('[data-testid="c3d-cell"]')?.closest("td");
    let nx = td?.nextElementSibling ?? null;
    while (nx && nx.getBoundingClientRect().width === 0) nx = nx.nextElementSibling; // bỏ cột ẩn trên điện thoại
    return nx ? Math.round(nx.getBoundingClientRect().width) : -1;
  });
  check(W, narrow >= 60, `cột sau ô Đồng thuận rộng ${narrow}px (≥ 60px)`);
  const over2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(W, over2 <= 1, `Bộ Lọc không tràn ngang (${over2}px)`);
  if (OUT && okCell) { await cell.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, `filters-${W}.png`) }); }
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
