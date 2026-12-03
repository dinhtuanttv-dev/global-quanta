// EW5 (03/12/2026) — Kiểm tra giao diện Elliott Pro v4 trong tab Kỹ thuật trên một bản dựng thật, ở 2 khổ (1920, 390).
// Chạy: node scripts/e2e/elliott-v4.e2e.mjs <URL bản dựng> [thư mục ảnh]
//   - Playwright lấy từ backend/node_modules (đã có trong dự án). Không chứa thông tin đăng nhập trong mã:
//     E2E_EMAIL / E2E_PASSWORD nếu trang yêu cầu đăng nhập; hoặc E2E_FAKE_SESSION=1 với bản dựng cục bộ (phiên giả, chỉ đọc dữ liệu
//     thị trường công khai từ Gateway; mọi route cần tài khoản trả rỗng).
// Kiểm: panel có thang vị trí v4 + ô kịch bản + dòng lồng khung; 6 thẻ + data-testid cũ còn; lớp v4 mặc định TẮT; bật lớp không lỗi;
//       0 tràn ngang, 0 lỗi trang, 0 chữ < 11px trong phần v4. Thoát mã 1 nếu có điều kiện không đạt.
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

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  if (process.env.E2E_FAKE_SESSION === "1") {
    await ctx.addInitScript(() => {
      localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
    });
    await ctx.route(GW, async (route) => {
      const req = route.request();
      const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
      try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); } catch { await route.abort().catch(() => {}); }
    });
  }
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.waitForTimeout(2000);
  if (await p.locator("#login-email").count()) {
    if (!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD) { console.error("Cần E2E_EMAIL/E2E_PASSWORD hoặc E2E_FAKE_SESSION=1."); process.exit(2); }
    await p.fill("#login-email", process.env.E2E_EMAIL); await p.fill("#login-password", process.env.E2E_PASSWORD); await p.click(".login-btn"); await p.waitForTimeout(2500);
  }
  // Mở bảng Elliott: nút nhóm Elliott (data-tab=elliott) trong dock / thanh phân tích.
  const opener = p.locator('[data-dock-tab="elliott"]').first();
  await opener.waitFor({ timeout: 90_000 }).catch(() => {});
  if (await opener.count()) await opener.click().catch(() => {});
  const panel = p.locator('[data-testid="elliott-pro-panel"]').first();
  await panel.waitFor({ timeout: 60_000 }).catch(() => {});
  check(W, (await panel.count()) > 0, "có bảng Elliott Pro");
  await p.locator('[data-testid="elliott-v4-ladder"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  check(W, (await p.locator('[data-testid="elliott-v4-row"]').count()) > 0, "thang vị trí v4 có dòng");
  check(W, (await p.locator('[data-testid="elliott-v4-card-primary"]').count()) === 1, "có ô kịch bản chính");
  check(W, /✓/.test(await p.locator('[data-testid="elliott-v4-nested"]').first().innerText().catch(() => "")), "Ngày lồng trong Tuần");
  check(W, (await p.locator('[data-testid^="elliott-pro-tab-"]').count()) === 6, "đủ 6 thẻ");
  for (const id of ["elliott-pro-toggle", "elliott-pro-overview"]) check(W, (await p.locator(`[data-testid="${id}"]`).count()) > 0, `còn data-testid ${id}`);
  const v4t = p.locator('[data-testid="elliott-v4-toggle"]').first();
  check(W, (await v4t.getAttribute("aria-pressed")) === "false", "lớp v4 mặc định tắt");
  const small = await p.evaluate(() => [...document.querySelectorAll('[data-testid="elliott-v4-overview"] *, [data-testid="elliott-v4-source"], [data-testid="elliott-v4-evidence"]')]
    .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11 && e.offsetParent !== null).length);
  check(W, small === 0, `phần v4 không có chữ < 11px (thấy ${small})`);
  if (OUT) await panel.screenshot({ path: path.join(OUT, `elliott-v4-panel-${W}.png`) }).catch(() => {});
  await v4t.click().catch(() => {});
  await p.waitForTimeout(1500);
  check(W, (await v4t.getAttribute("aria-pressed")) === "true", "bật lớp v4");
  if (OUT) await p.screenshot({ path: path.join(OUT, `elliott-v4-chart-${W}.png`) });
  for (const id of ["rules", "performance", "book"]) { await p.locator(`[data-testid="elliott-pro-tab-${id}"]`).first().click().catch(() => {}); await p.waitForTimeout(400); }
  check(W, (await p.locator('[data-testid="elliott-v4-metrics"]').count()) + (await p.locator('[data-testid="elliott-v3-frames"]').count()) > 0, "thẻ Hiệu quả / Theo sách hiển thị");
  check(W, (await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, "không tràn ngang");
  check(W, errs.length === 0, `không lỗi trang (${errs.slice(0, 2).join(" | ")})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.error(`KHÔNG ĐẠT ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("ĐẠT");
