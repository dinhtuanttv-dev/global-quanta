// T-092 (20/12/2026): bảng 3D Cấu trúc MTF hợp nhất (cờ mtf3Space3d) — E2E trình duyệt trên bản dựng, dữ liệu Gateway thật (GET).
// Ép cờ ở phía trình duyệt (E2E_FORCE_FLAG=1, mặc định bật) vì Gateway production chưa bật. Chạy:
//   E2E_FAKE_SESSION=1 node scripts/e2e/mtf3-space.e2e.mjs <URL> [thư mục ảnh] [mã,mã]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const TICKERS = (process.argv[4] || "HPG,VNM").toUpperCase().split(",");
const FORCE = process.env.E2E_FORCE_FLAG !== "0";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.addInitScript(() => {
  localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
});
await ctx.route(GW, async (route) => {
  const req = route.request(), url = req.url();
  const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (FORCE && /\/api\/market\/features(\?|$)/.test(url)) {
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); const j = await r.json(); return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ ...j, mtf3Space3d: true }) }); } catch { /* rơi xuống */ }
  }
  if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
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

let first = true;
for (const T of TICKERS) {
  console.log(`\n--- ${T} ---`);
  await input.fill(T); await input.press("Enter");
  await p.locator('[data-dock-tab="structure"]').waitFor({ timeout: 90_000 });
  await p.waitForTimeout(2500);
  if (first) await p.locator('[data-dock-tab="structure"]').click(); // lần sau dock đã mở: bấm nữa sẽ đóng
  first = false;
  const on = p.getByRole("button", { name: /Bật Cấu trúc MTF/ });
  if (await on.count()) { await on.first().click(); await p.waitForTimeout(2500); }
  const tab = p.getByRole("button", { name: /Mô phỏng 3D/ }).or(p.getByRole("tab", { name: /Mô phỏng 3D/ })).first();
  await tab.waitFor({ timeout: 60_000 });
  check(true, "tab 'Mô phỏng 3D' có mặt khi bật cờ");
  await tab.click();
  await p.locator('[data-testid="mtf3-space"]').waitFor({ timeout: 60_000 });
  await p.waitForTimeout(1500);
  const modes = [["Đường hầm", /Đường hầm/], ["Phễu VCP", /Phễu VCP/], ["Quỹ đạo", /Quỹ đạo/]];
  for (const [name, re] of modes) {
    await p.getByRole("button", { name: re }).first().click();
    await p.waitForTimeout(1200);
    const txt = (await p.locator('[data-testid="mtf3-space"]').innerText()).replace(/\s+/g, " ");
    const degraded = await p.locator('[data-testid="m3s-degraded"]').count();
    const empty = await p.locator('[data-testid="m3s-empty"]').count();
    const hasCanvas = await p.locator('[data-testid="m3s-canvas"]').count();
    console.log(`  [${name}] canvas=${hasCanvas} suy giảm=${degraded} trống=${empty} | ${txt.slice(0, 220)}`);
    check(/KHÔNG ĐẠT/.test(txt), `${name}: có nhãn MÔ TẢ · kiểm định KHÔNG ĐẠT`);
    check(!/\b(MUA|BÁN)\b|TÍN HIỆU/.test(txt), `${name}: không có từ MUA/BÁN/TÍN HIỆU`);
    check(!/NaN|undefined|Infinity/.test(txt), `${name}: không NaN/undefined/Infinity`);
    check(hasCanvas === 1 || empty === 1, `${name}: có canvas hoặc thông báo thiếu dữ liệu`);
    if (hasCanvas) {
      const c = p.locator('[data-testid="m3s-canvas"]').first();
      await c.scrollIntoViewIfNeeded();
      const s0 = await c.screenshot();
      const bb = await c.boundingBox();
      await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 150, bb.y + bb.height / 2 + 40, { steps: 8 }); await p.mouse.up();
      await p.waitForTimeout(300);
      check(!s0.equals(await c.screenshot()), `${name}: kéo chuột xoay được (ảnh đổi)`);
      if (OUT) await c.screenshot({ path: path.join(OUT, `mtf3-${name.replace(/\W+/g, "")}-${T}.png`) });
    }
  }
}
// cờ tắt: không có tab
if (FORCE) {
  const ctx2 = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx2.addInitScript(() => { localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } })); });
  await ctx2.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); } catch { await route.abort().catch(() => {}); }
  });
  const q = await ctx2.newPage();
  await q.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const inp = q.locator('[data-testid="ta-ticker-selector"] input').first();
  await inp.waitFor({ timeout: 90_000 }); await inp.fill("HPG"); await inp.press("Enter");
  await q.locator('[data-dock-tab="structure"]').waitFor({ timeout: 90_000 }); await q.waitForTimeout(2500);
  await q.locator('[data-dock-tab="structure"]').click(); await q.waitForTimeout(1500);
  { const on2 = q.getByRole("button", { name: /Bật Cấu trúc MTF/ }); if (await on2.count()) { await on2.first().click(); await q.waitForTimeout(3500); } }
  check((await q.getByRole("button", { name: /Mô phỏng 3D/ }).count()) + (await q.getByRole("tab", { name: /Mô phỏng 3D/ }).count()) === 0, "cờ tắt (Gateway thật): không có tab 'Mô phỏng 3D'");
}
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
