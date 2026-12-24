// T-231 — lớp "Mô hình giá (Pring)" trên chart đổi nhãn Đỉnh/Đáy sang đếm sóng Elliott, sau cờ FEATURE_PSV2_EW.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/pring-layer-waves.e2e.mjs <URL bản dựng> [thư mục ảnh] [MÃ, mặc định VRE]
// Cờ được ép trong phản hồi /api/market/features (chỉ trong trình duyệt E2E) để so bật / tắt trên cùng bản dựng.
// Kiểm:
//   cờ tắt: bật lớp Pring -> không có chip "Nhãn: …" (như main).
//   cờ bật: chip "Mô hình giá (Pring) · Nhãn: Sóng"; bấm -> "Nhãn: Đỉnh/Đáy" + localStorage; 0 lỗi trang, 0 tràn ngang. Khổ 1920 và 390.
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const SYM = process.argv[4] || "VRE";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const browser = await chromium.launch();
for (const [W, EW] of [[1920, false], [1920, true], [390, true]]) {
  const tag = `${W}${EW ? "·bật" : "·tắt"}`;
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (/\/api\/market\/features(\?|$)/.test(req.url()) && r.ok()) {
        const j = await r.json();
        return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ ...j, psv2Ew: EW }) });
      }
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-chart"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  await p.waitForTimeout(2500);
  // Đổi mã.
  const box = p.locator('input[placeholder="Đổi mã… (Enter)"]:visible').first();
  if (await box.count()) { await box.fill(SYM); await box.press("Enter"); }
  else {
    // Điện thoại: ô đổi mã có thể nằm sau nút tìm.
    const any = p.locator('input[placeholder^="Đổi mã"]').first();
    await any.fill(SYM).catch(() => {}); await any.press("Enter").catch(() => {});
  }
  await p.waitForTimeout(4000);
  // Bật lớp Pring.
  const opener = W < 768 ? p.locator('[data-testid="mobile-layers"]') : p.locator('[data-testid="layers-menu-btn"]');
  await opener.first().click();
  const pr = p.locator('[data-layer="pring"]:visible').first();
  await pr.waitFor({ timeout: 15_000 }).catch(() => {});
  check(tag, (await pr.count()) > 0, "có công tắc lớp Mô hình giá (Pring)");
  if ((await pr.getAttribute("aria-pressed")) !== "true") await pr.click();
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  if (await p.locator('[data-testid="sheet-layers"][open]').count()) { await p.keyboard.press("Escape"); }
  const chip = p.locator('[data-testid="pring-waves-chip"]');
  await chip.first().waitFor({ timeout: EW ? 30_000 : 8_000 }).catch(() => {});
  if (!EW) check(tag, (await chip.count()) === 0, "cờ tắt: không có chip Nhãn của lớp Pring");
  else {
    const tg = p.locator('[data-testid="pring-waves-toggle"]');
    check(tag, (await tg.count()) === 1 && (await tg.innerText()).trim() === "Nhãn: Sóng", `chip lớp Pring có "Nhãn: Sóng" (${(await tg.count()) ? await tg.innerText() : "không có"})`);
    if (OUT) { await p.waitForTimeout(800); await p.locator('[data-testid="ta-chart"]').first().screenshot({ path: path.join(OUT, `pring-layer-song-${W}.png`) }); }
    if (await tg.count()) {
      await tg.click(); await p.waitForTimeout(500);
      const ls = await p.evaluate(() => localStorage.getItem("gq.ta.patternWaves"));
      check(tag, (await tg.innerText()).trim() === "Nhãn: Đỉnh/Đáy" && ls === "0", `bấm -> "Nhãn: Đỉnh/Đáy", localStorage=${ls}`);
      if (OUT) await p.locator('[data-testid="ta-chart"]').first().screenshot({ path: path.join(OUT, `pring-layer-dinhday-${W}.png`) });
    }
  }
  const ow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tag, ow <= 1, `không tràn ngang (${ow}px)`);
  check(tag, errs.length === 0, `0 lỗi trang${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `KHÔNG ĐẠT (${fails.length})` : "ĐẠT");
process.exit(fails.length ? 1 : 0);
