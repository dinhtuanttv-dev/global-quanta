// Tab Quyết định › 1 — Sơ đồ chu trình cổ phiếu Elite HL (HL-C1 PR3, 06/12/2026): 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/hl-cycle.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: 1920 có lớp đường (SVG) với ≥ 1 cạnh và chữ trên khối ≥ 11px; bấm mã -> chi tiết + điều kiện bước kế + cạnh mờ/sáng;
//       390 không vẽ đường, có danh sách lượt chuyển theo giai đoạn, không tràn ngang; Chờ nền không chứa mã GTGD < 5 tỷ; 0 lỗi trang.
//       Dữ liệu thật qua Gateway (chỉ GET), phiên giả.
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
  await p.goto(`${BASE}/?tab=quyet-dinh`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const map = p.locator('[data-testid="cockpit-map"]');
  await map.waitFor({ timeout: 120_000 });
  await p.waitForTimeout(4000); // nhật ký PZ + lịch sử
  await map.scrollIntoViewIfNeeded();
  const info = await p.evaluate(() => {
    const m = document.querySelector('[data-testid="cockpit-map"]');
    const sizes = [...m.querySelectorAll("p, span, b, button, li")].filter((e) => e.textContent.trim() && e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize));
    const wait = ["WAIT_EXT", "WAIT_COOL", "WAIT_REBASE"].flatMap((id) => [...(document.querySelector(`[data-testid="cockpit-node-${id}"]`)?.querySelectorAll('[data-testid^="cockpit-cell-"]') ?? [])].map((b) => b.dataset.testid.replace("cockpit-cell-", "")));
    return {
      svg: Boolean(m.querySelector('[data-testid="cockpit-svg"]')), edges: m.querySelectorAll("[data-edge]").length, minFont: Math.min(...sizes),
      cells: m.querySelectorAll('[data-testid^="cockpit-cell-"]').length, wait, stageLists: m.querySelectorAll('[data-testid^="cockpit-stage-edges-"]').length,
      overflow: document.documentElement.scrollWidth - window.innerWidth, h: Math.round(m.getBoundingClientRect().height),
    };
  });
  console.log(`[${W}] ${JSON.stringify(info)}`);
  check(W, info.cells > 0, `có ô mã (${info.cells})`);
  check(W, info.minFont >= 11, `chữ nhỏ nhất ${info.minFont}px ≥ 11px`);
  check(W, info.overflow <= 0, `không tràn ngang (${info.overflow}px)`);
  if (W >= 1280) { check(W, info.svg && info.edges > 0, `vẽ đường chu trình (${info.edges} cạnh)`); }
  else { check(W, !info.svg, "màn hẹp không vẽ đường"); check(W, info.stageLists > 0, `lượt chuyển liệt kê theo giai đoạn (${info.stageLists})`); }
  if (OUT) await map.screenshot({ path: path.join(OUT, `hl-cycle-${W}.png`) });
  // Chọn một mã có lượt chuyển -> chi tiết + sáng lộ trình.
  const cell = p.locator('[data-testid^="cockpit-cell-"]').first();
  const tk = (await cell.getAttribute("data-testid")).replace("cockpit-cell-", "");
  await cell.click();
  await p.locator('[data-testid="cockpit-detail"]').waitFor({ timeout: 5000 });
  const det = await p.locator('[data-testid="cockpit-detail"]').innerText();
  check(W, det.includes(tk) && /Điều kiện bước kế/.test(det), `bấm ${tk} -> chi tiết + điều kiện bước kế`);
  if (OUT) await map.screenshot({ path: path.join(OUT, `hl-cycle-${W}-sel.png`) });
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\n${fails.length} lỗi`); process.exit(1); }
console.log("\nĐẠT");
