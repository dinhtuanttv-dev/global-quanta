// Tab Price Action (PA2, 16/12/2026, docs/price-action-dock): dưới chart Kỹ thuật, sau công tắc FEATURE_PA_DOCK.
// Dữ liệu lấy Gateway thật; PA_FORCE=1 chỉ thay /api/market/features thành paDock:true (thử trước khi đặt biến trên Railway).
// Không có PA_FORCE: kiểm theo giá trị Gateway đang trả. Chạy:
//   E2E_FAKE_SESSION=1 [PA_FORCE=1|0] node scripts/e2e/price-action-dock.e2e.mjs <URL bản dựng> [thư mục ảnh] [mã]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const TICKER = (process.argv[4] || "HPG").toUpperCase();
const FORCE = process.env.PA_FORCE; // "1" ép bật, "0" ép tắt, không đặt = theo Gateway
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
let gatewayPaDock = null;
await ctx.route(GW, async (route) => {
  const req = route.request(), url = req.url();
  const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
  try {
    const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
    if (/\/api\/market\/features(\?|$)/.test(url) && r.ok()) {
      const doc = await r.json();
      gatewayPaDock = doc.paDock === true;
      const body = FORCE === "1" || FORCE === "0" ? { ...doc, paDock: FORCE === "1" } : doc;
      return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    }
    await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
  } catch { await route.abort().catch(() => {}); }
});
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=analysis`, { waitUntil: "domcontentloaded", timeout: 90_000 });
const input = p.locator('[data-testid="ta-ticker-selector"] input').first();
await input.waitFor({ timeout: 90_000 });
await input.fill(TICKER); await input.press("Enter");
await p.locator('[data-dock-tab="structure"]').waitFor({ timeout: 90_000 });
await p.waitForTimeout(2500);
const tabs = await p.evaluate(() => [...document.querySelectorAll("[data-dock-tab]")].map((e) => `${e.getAttribute("data-dock-tab")}:${e.textContent?.trim()}`));
const on = FORCE === "1" ? true : FORCE === "0" ? false : gatewayPaDock;
console.log(`Gateway paDock=${gatewayPaDock} · kiểm với paDock=${on} · tab: ${tabs.join(" | ")}`);

if (!on) {
  check(tabs.some((t) => t.startsWith("indicators:Chỉ báo")), "công tắc tắt: còn tab Chỉ báo");
  check(!tabs.some((t) => t.startsWith("priceaction")), "công tắc tắt: không có tab Price Action");
  await p.locator('[data-dock-tab="indicators"]').click();
  await p.locator('[data-testid="oscillator-panel"]').waitFor({ timeout: 30_000 }).catch(() => {});
  check(await p.locator('[data-testid="oscillator-panel"]').isVisible(), "công tắc tắt: thẻ RSI / MACD / ADX như main");
} else {
  check(tabs.map((t) => t.split(":")[0]).join(",") === "structure,elliott,methods,flow,priceaction,backtest,log", "Price Action thay đúng chỗ Chỉ báo");
  check(!tabs.some((t) => t.includes("Chỉ báo")), "không còn tab Chỉ báo");
  await p.locator('[data-dock-tab="priceaction"]').click();
  await p.locator('[data-testid="pa-dock-context"]').waitFor({ timeout: 60_000 }).catch(() => {});
  // Thẻ chờ danh sách mã (sàn) rồi mới tính — không còn trạng thái "Đang tải" khi khối bối cảnh đã hiện.
  const ids = ["pa-dock-context", "pa-dock-buy", "pa-dock-sell", "pa-dock-zones", "pa-dock-patterns", "pa-dock-swings", "pa-dock-study", "pa-dock-validation"];
  for (const id of ids) check(await p.locator(`[data-testid="${id}"]`).isVisible(), `khối ${id} hiện`);
  check((await p.locator('[data-testid="oscillator-panel"]').count()) === 0, "thẻ RSI / MACD / ADX đã gỡ khỏi tab (Q1)");
  check((await p.getByText("MS-GARCH · dải rủi ro").count()) === 0, "thẻ MS-GARCH đã gỡ khỏi tab (Q1)");
  const ctxText = await p.locator('[data-testid="pa-dock-context"]').textContent();
  check(/HOSE|HNX|UPCOM/.test(ctxText ?? ""), `bối cảnh có sàn (${(ctxText ?? "").replace(/\s+/g, " ").slice(0, 160)})`);
  const nz = await p.locator('[data-testid="pa-dock-zone"]').count(), np = await p.locator('[data-testid="pa-dock-pattern"]').count(), ns = await p.locator('[data-testid="pa-dock-swing"]').count();
  check(nz > 0 && np > 0 && ns > 0, `có vùng (${nz}), mẫu nến (${np}), đỉnh/đáy (${ns}) trên dữ liệu thật`);
  check(/KHÔNG ĐẠT/.test((await p.locator('[data-testid="pa-dock-validation"]').textContent()) ?? ""), "nhãn PA-VOL-r1 KHÔNG ĐẠT");
  // PA4: nút cảnh báo trên thẻ setup (khung Ngày). Phiên E2E giả không có tài khoản Gateway -> nút tắt + lý do "Cần đăng nhập";
  // E2E_ALERTS_LOGGED_IN=1 (phiên thật) -> nút bật.
  const nAl = await p.locator('[data-testid="pa-dock-alerts"]').count();
  check(nAl > 0, `thẻ setup có nút cảnh báo (${nAl})`);
  if (nAl) {
    const t = (await p.locator('[data-testid="pa-dock-alerts"]').first().textContent()) ?? "";
    check(/Đóng cửa (vượt|thủng) (kích hoạt|cắt lỗ)/.test(t), `nút cảnh báo theo giá đóng cửa (${t.replace(/\s+/g, " ").slice(0, 120)})`);
    const dis = await p.locator('[data-testid="pa-dock-alerts"] button').first().isDisabled();
    check(process.env.E2E_ALERTS_LOGGED_IN === "1" ? !dis : dis && /Cần đăng nhập/.test(t), process.env.E2E_ALERTS_LOGGED_IN === "1" ? "đã đăng nhập: nút bật" : "chưa có tài khoản Gateway: nút tắt + lý do");
  }
  const pad = await p.evaluate(() => getComputedStyle(document.querySelector('[data-testid="pa-dock-context"]')).paddingLeft);
  check(pad !== "0px", `hộp có lề trong (padding ${pad})`);
  // Chỉ để chụp ảnh: bỏ chiều cao cố định của khung dock (cuộn bên trong) cho thấy đủ 6 khối.
  const fullShot = async (name) => { if (!OUT) return; await p.evaluate(() => { const b = document.querySelector('[data-dock-panel="priceaction"]')?.closest(".ws-dock-body"); if (b) b.style.height = "auto"; });
    const el = p.locator('[data-testid="pa-dock"]'); await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(300);
    const box = await el.boundingBox(); if (!box) return;
    await p.setViewportSize({ width: 1920, height: Math.min(4000, Math.ceil(box.height) + 200) }); await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(300);
    await el.screenshot({ path: path.join(OUT, name) }).catch(() => {}); await p.setViewportSize({ width: 1920, height: 1080 }); };
  await fullShot(`pa-dock-${TICKER}-D.png`);
  // bấm một đỉnh/đáy -> chart thu khung (không lỗi trang)
  await p.locator('[data-testid="pa-dock-swing"]').first().click();
  await p.waitForTimeout(600);
  // Khung tuần
  await p.locator('[data-testid="tf-menu-btn"]').first().click();
  const wBtn = p.locator('[data-testid="tf-menu"] [data-tf="W"]').first();
  if (await wBtn.count()) {
    await wBtn.click(); await p.waitForTimeout(2500);
    const t = (await p.locator('[data-testid="pa-dock-context"]').textContent().catch(() => "")) ?? "";
    check(/Cấu trúc tuần/.test(t) && /Cấu trúc ngày \(bối cảnh\)/.test(t), "khung tuần: cấu trúc tuần + ngày làm bối cảnh");
    await fullShot(`pa-dock-${TICKER}-W.png`);
  } else check(false, "không tìm thấy nút khung W");
}
// PA3: lớp Price Action trong hộp Chỉ báo (chỉ khi công tắc bật); bật lớp -> chart vẽ thêm (ảnh vùng chart khác trước khi bật).
{
  await p.locator('[data-testid="tf-menu-btn"]').first().click().catch(() => {});
  await p.locator('[data-testid="tf-menu"] [data-tf="D"]').first().click().catch(() => {});
  await p.waitForTimeout(2500);
  const chart = p.locator('[role="application"][aria-label^="Biểu đồ"]').first();
  const openPicker = async () => { await p.locator('[data-testid="indicators-btn"]:visible').first().click(); await p.locator('[data-testid="indicator-search"]').fill("price action"); await p.waitForTimeout(400); };
  await openPicker();
  const item = p.locator('[data-picker-layer="priceAction"]').first();
  const has = (await item.count()) === 1;
  if (!on) {
    check(!has, "công tắc tắt: hộp Chỉ báo không có lớp Price Action");
    await p.keyboard.press("Escape");
  } else {
    check(has, "hộp Chỉ báo có lớp Price Action");
    if (has) {
      check((await item.getAttribute("aria-pressed")) === "false", "lớp Price Action mặc định tắt");
      await p.keyboard.press("Escape"); await p.waitForTimeout(500);
      const before = await chart.screenshot();
      await openPicker();
      await item.click(); await p.waitForTimeout(300);
      check((await item.getAttribute("aria-pressed")) === "true", "bật được lớp Price Action");
      await p.keyboard.press("Escape"); await p.waitForTimeout(2500);
      const after = await chart.screenshot();
      check(!before.equals(after), "chart vẽ thêm lớp Price Action (ảnh trước / sau khác nhau)");
      if (OUT) await chart.screenshot({ path: path.join(OUT, `pa-layer-${TICKER}-D.png`) });
      await p.locator('[data-testid="tf-menu-btn"]').first().click().catch(() => {});
      await p.locator('[data-testid="tf-menu"] [data-tf="W"]').first().click().catch(() => {});
      await p.waitForTimeout(3000);
      if (OUT) await chart.screenshot({ path: path.join(OUT, `pa-layer-${TICKER}-W.png`) });
      // trả lại trạng thái tắt (lớp lưu theo tài khoản / máy)
      await openPicker(); await item.click().catch(() => {}); await p.keyboard.press("Escape");
    }
  }
}
if (OUT) await p.screenshot({ path: path.join(OUT, `pa-dock-${TICKER}-page-${on ? "on" : "off"}.png`), fullPage: false });
check(errs.length === 0, `không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
