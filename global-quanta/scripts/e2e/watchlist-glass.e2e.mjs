// OG2 (05/12/2026, docs/overview-glass/00 §2 B9): thanh ★ Danh mục trên chủ đề kính — 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/watchlist-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: thanh danh mục hiện khi chọn rổ ★; chip chỉ có mã (không còn nút ghim/ghi chú/xoá trên chip); bấm chip mở menu nhỏ;
//       ghim -> chấm + lên đầu; menu ⋯ có Mới / Đổi tên / Xoá; chip bo viên thuốc; 0 tràn ngang; 0 lỗi trang. Gateway chỉ GET, phiên giả.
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
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=tong-quan&view=bang`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="scan-panel"]').waitFor({ timeout: 90_000 });
  await p.locator('[role="tab"]', { hasText: "★" }).first().click();
  const bar = p.locator('[data-testid="watchlist-bar"]');
  await bar.waitFor({ timeout: 30_000 });
  for (const t of ["FPT", "HPG", "VCB"]) {
    await bar.locator('input[aria-label="Thêm mã vào danh mục"]').fill(t);
    await bar.locator(".wl-add-btn").click();
    await p.waitForTimeout(150);
  }
  await bar.locator('[data-testid="wl-chip-HPG"]').waitFor({ timeout: 10_000 });
  const chipOnly = await bar.locator(".wl-chip-wrap button").count() === await bar.locator(".wl-chip").count();
  await bar.locator('[data-testid="wl-chip-VCB"]').click();
  const menuOpen = await p.locator('[data-testid="wl-chip-menu-VCB"]').isVisible();
  await p.locator('button[aria-label="Ghim VCB lên đầu"]').click();
  await p.waitForTimeout(200);
  const m = await p.evaluate(() => {
    const chips = [...document.querySelectorAll(".wl-chip")];
    const first = chips[0];
    return {
      order: chips.map((c) => c.dataset.testid?.replace("wl-chip-", "")).join(","),
      pinDot: !!document.querySelector('[data-testid="wl-chip-VCB"] .wl-dot.is-pin'),
      radius: first ? getComputedStyle(first).borderRadius : "", font: first ? getComputedStyle(first).fontFamily.split(",")[0] : "",
      menuClosed: !document.querySelector(".wl-pop"), overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  await bar.locator('button[aria-label="Thao tác danh mục"]').click();
  const menuItems = await p.locator('[data-testid="watchlist-menu"] button').allInnerTexts();
  if (OUT) await p.screenshot({ path: path.join(OUT, `watchlist-glass-${W}.png`) });
  await p.keyboard.press("Escape");
  const escClosed = await p.locator('[data-testid="watchlist-menu"]').count() === 0;
  await bar.locator('[data-testid="wl-chip-HPG"]').click();
  if (OUT) await p.locator('[data-testid="watchlist-bar"]').screenshot({ path: path.join(OUT, `watchlist-chipmenu-${W}.png`) }).catch(() => {});
  console.log(`[${W}] ${JSON.stringify({ ...m, chipOnly, menuOpen, menuItems, escClosed })}`);
  check(W, chipOnly, "chip chỉ có mã (không còn nút phụ trên chip)");
  check(W, menuOpen, "bấm chip mở menu thao tác của mã");
  check(W, m.pinDot && m.order.startsWith("VCB"), `ghim -> chấm vàng + lên đầu (${m.order})`);
  check(W, m.menuClosed, "chọn thao tác xong menu tự đóng");
  check(W, m.radius === "999px" && /Outfit/.test(m.font), `chip viên thuốc, chữ Outfit (${m.radius}, ${m.font})`);
  check(W, menuItems.some((s) => /Mới/.test(s)) && menuItems.some((s) => /Đổi tên/.test(s)) && menuItems.some((s) => /Xoá/.test(s)), `menu ⋯ có Mới / Đổi tên / Xoá (${menuItems.join(" | ")})`);
  check(W, escClosed, "Esc đóng menu");
  check(W, m.overflow <= 0, `không tràn ngang (${m.overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang (${errs.length}${errs.length ? ": " + errs[0] : ""})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT tất cả.");
