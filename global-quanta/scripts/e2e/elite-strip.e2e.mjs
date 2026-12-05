// Tab Kỹ thuật › 1 — dải Danh mục Elite HL + cổ phiếu chờ (05/12/2026), cùng hàng thanh tab con: 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/elite-strip.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: 1920 hàng tab con KHÔNG cao thêm, chart không bị đẩy xuống; 390 chỉ thêm ≤ 1 dòng; bấm mã -> chart đổi mã;
//       thu gọn nhớ sau tải lại; 0 lỗi trang; 0 tràn ngang. Dữ liệu thật qua Gateway (chỉ GET), phiên giả.
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); }
    catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-workspace"]').waitFor({ timeout: 90_000 });
  const strip = p.locator('[data-testid="elite-strip"]');
  await strip.waitFor({ timeout: 60_000 });
  await p.locator('[data-testid="elite-strip-items"] button').first().waitFor({ timeout: 60_000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const measure = () => p.evaluate(() => {
    const tab = document.querySelector('[data-testid="ta-subtab-analysis"]').closest('[role="tablist"]');
    const row = tab.parentElement.getBoundingClientRect();
    const ws = document.querySelector('[data-testid="ta-workspace"]').getBoundingClientRect();
    return { rowH: Math.round(row.height), tabH: Math.round(tab.getBoundingClientRect().height), wsTop: Math.round(ws.top + window.scrollY), overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  const open = await measure();
  const chips = await p.locator('[data-testid="elite-strip-items"] button').count();
  console.log(`[${W}] mở: ${JSON.stringify(open)} · ${chips} mã`);
  if (OUT) await p.screenshot({ path: path.join(OUT, `elite-strip-${W}.png`), clip: { x: 0, y: 0, width: W, height: Math.min(W < 768 ? 844 : 1080, open.wsTop + 160) } });
  check(W, chips > 0, `có chip mã (${chips})`);
  check(W, open.overflow <= 0, `không tràn ngang (${open.overflow}px)`);
  const first = p.locator('[data-testid="elite-strip-items"] button:not([aria-current="true"])').first();
  const t = (await first.getAttribute("data-testid")).replace("elite-strip-", "");
  await first.click();
  await p.waitForTimeout(3000);
  const head = await p.locator('[data-testid="ws-header"]').innerText();
  check(W, head.includes(t), `bấm ${t} -> chart đổi sang ${t}`);
  check(W, (await p.locator(`[data-testid="elite-strip-${t}"]`).getAttribute("aria-current")) === "true", "chip mã đang xem được đánh dấu");
  for (const g of ["queue", "watch", "portfolio"]) await p.locator(`[data-testid="elite-strip-tab-${g}"]`).click();
  await p.locator('[data-testid="elite-strip-close"]').click();
  await p.waitForTimeout(500);
  const closed = await measure();
  console.log(`[${W}] thu gọn: ${JSON.stringify(closed)}`);
  if (W >= 768) {
    check(W, open.rowH <= closed.rowH + 2 && open.rowH <= open.tabH + 2, `hàng tab con không cao thêm (mở ${open.rowH}px, thu gọn ${closed.rowH}px, tab ${open.tabH}px)`);
    check(W, Math.abs(open.wsTop - closed.wsTop) <= 2, `chart không bị đẩy xuống (${open.wsTop} vs ${closed.wsTop})`);
  } else {
    check(W, open.wsTop - closed.wsTop <= 44, `màn hẹp chỉ thêm ≤ 1 dòng (${open.wsTop - closed.wsTop}px)`);
  }
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator('[data-testid="elite-strip-open"]').waitFor({ timeout: 60_000 });
  check(W, true, "thu gọn được nhớ sau khi tải lại");
  await p.locator('[data-testid="elite-strip-open"]').click();
  check(W, await strip.isVisible(), "mở lại được");
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.error(`\n${fails.length} lỗi:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT.");
