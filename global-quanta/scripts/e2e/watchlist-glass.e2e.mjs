// ★ Danh mục trên bảng Tổng quan — 3 khổ (1920, 1280, 390). OG2 05/12/2026; PR-2 tinh chỉnh bảng giá 18/12/2026.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/watchlist-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm (PR-2): rổ ★ không còn thanh 2 hàng / dải chip; nút ▾ mở menu quản lý (hiện trọn, trên đèn AI Thần đèn ở mobile);
//       dán nhiều mã một lần -> dòng lên bảng; ghim từ ★ của dòng -> chấm vàng ở sao + lên đầu; Mới / Đổi tên / Xoá; Esc đóng;
//       mã không lên bảng -> dòng cảnh báo, ✕ bỏ được (có Hoàn tác); "N mã" không lặp tên rổ; 0 tràn ngang; 0 lỗi trang.
//       Gateway chỉ GET, phiên giả.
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
for (const W of [1920, 1280, 390]) {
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
  const H = W < 768 ? 844 : 1080;
  await p.goto(`${BASE}/?tab=tong-quan&view=bang`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="scan-panel"]').waitFor({ timeout: 90_000 });
  await p.locator('[data-testid="basket-watchlist"]').click();
  await p.waitForTimeout(300);
  check(W, await p.locator('[data-testid="watchlist-bar"], .wl-chip').count() === 0, "rổ ★: không còn thanh danh mục / dải chip");
  const menuBtn = p.locator('[data-testid="watchlist-menu-btn"]');
  await menuBtn.click();
  const menu = p.locator('[data-testid="watchlist-menu"]');
  await menu.waitFor({ timeout: 10_000 });
  await menu.locator('input[aria-label="Thêm mã vào danh mục"]').fill("fpt, hpg vcb");
  await menu.locator(".wl-add-btn").click();
  await p.locator('tr[data-ticker="VCB"]').first().waitFor({ timeout: 30_000 });
  const box = await menu.boundingBox();
  const vis = await p.evaluate((r) => { const m = document.querySelector('[data-testid="watchlist-menu"]'); let h = 0, n = 0; for (let fx = 0.08; fx < 1; fx += 0.12) for (let fy = 0.08; fy < 1; fy += 0.12) { n++; const e = document.elementFromPoint(r.x + r.width * fx, r.y + r.height * fy); if (e && m.contains(e)) h++; } return [h, n]; }, box);
  check(W, vis[0] === vis[1] && box.x >= 0 && box.x + box.width <= W && box.y + box.height <= (W < 768 ? H - 86 : H), `menu ▾ hiện trọn (${vis[0]}/${vis[1]}, đáy ${Math.round(box.y + box.height)}/${H})`);
  const menuItems = await menu.locator(".wl-actions button").allInnerTexts();
  check(W, ["Mới", "Đổi tên", "Xoá"].every((k) => menuItems.some((s) => s.includes(k))), `menu có Mới / Đổi tên / Xoá (${menuItems.join(" | ")})`);
  check(W, (await menu.textContent()).includes("Đã thêm 3 mã"), "dán 3 mã một lần -> báo đã thêm 3 mã");
  if (OUT) await p.screenshot({ path: path.join(OUT, `watchlist-menu-${W}.png`) });
  await p.keyboard.press("Escape");
  check(W, await menu.count() === 0 && await p.evaluate(() => document.activeElement?.dataset.testid) === "watchlist-menu-btn", "Esc đóng menu, tiêu điểm về nút ▾");
  await p.locator('[data-testid="star-VCB"]').first().click();
  await p.locator('button[aria-label="Ghim VCB lên đầu"]').click();
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => ({
    first: document.querySelector("tr[data-ticker]")?.getAttribute("data-ticker"),
    pinDot: !!document.querySelector('[data-testid="star-pin-VCB"]'),
    count: document.querySelector('[data-testid="scan-count"]')?.textContent,
    basket: document.querySelector('[data-testid="basket-watchlist"]')?.textContent,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  check(W, m.pinDot && m.first === "VCB", `ghim từ ★ của dòng -> chấm vàng ở sao + lên đầu (đầu bảng ${m.first})`);
  check(W, /^\d+ mã$/.test(m.count ?? "") && /^★ /.test(m.basket ?? "") && !/\(/.test(m.basket ?? ""), `"N mã" không lặp tên rổ (${m.count} · ${m.basket})`);
  // Mã đúng định dạng nhưng không có thật -> dòng cảnh báo gọn, bỏ được.
  await menuBtn.click();
  await menu.locator('input[aria-label="Thêm mã vào danh mục"]').fill("ZZQ");
  await menu.locator(".wl-add-btn").click();
  await p.keyboard.press("Escape");
  const issue = p.locator('[data-testid="watchlist-issues"]');
  const issueShown = await issue.locator("text=ZZQ").waitFor({ timeout: 30_000 }).then(() => true, () => false);
  check(W, issueShown, "mã không lên bảng -> dòng cảnh báo");
  if (issueShown) {
    if (OUT) await p.locator('[data-testid="scan-panel"]').screenshot({ path: path.join(OUT, `watchlist-issues-${W}.png`), clip: undefined }).catch(() => {});
    await issue.locator('button[aria-label="Bỏ ZZQ khỏi danh mục"]').click();
    await p.waitForTimeout(200);
    check(W, await p.locator('[data-testid="watchlist-issues"]').count() === 0 && await p.locator('[data-testid="watchlist-undo"]').count() === 1, "✕ bỏ mã lỗi, có Hoàn tác");
  }
  check(W, m.overflow <= 0, `không tràn ngang (${m.overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang (${errs.length}${errs.length ? ": " + errs[0] : ""})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT tất cả.");
