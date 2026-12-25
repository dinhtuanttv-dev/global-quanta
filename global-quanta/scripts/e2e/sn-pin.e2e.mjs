// SN-PIN — ghim mô hình Smart Note lên chart (cờ FEATURE_SN_PIN). Giả hai thiết bị cùng tài khoản: kho /note-pins giả trong bộ nhớ E2E.
// Kiểm: (1) A ghim -> chart vẽ mô hình kèm dấu ghim, PUT đúng dạng; (2) B (máy mới) mở cùng mã -> tự vẽ hoặc chip "Đã ghim" khác khung;
// (3) B bỏ ghim -> kho trống; (4) ghim trỏ mô hình không còn -> tự bỏ ghim + báo; (5) cờ tắt -> không nút ghim, không gọi /note-pins; 0 lỗi trang.
// Gateway production thật cho dữ liệu; chỉ /api/market/features (snPin) và /note-pins là giả.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/sn-pin.e2e.mjs <URL bản dựng> [mã]
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const SYM = (process.argv[3] || "VRE").toUpperCase();
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1"); process.exit(2); }

const kho = { pins: {}, updatedAt: null, n: 0, puts: [], gets: 0 };
const results = [];
const check = (tag, ok, msg) => { results.push(ok); console.log(`${ok ? "✔" : "✘"} [${tag}] ${msg}`); };

async function open(browser, { pin = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } }); // máy mới: localStorage trống
  await ctx.addInitScript(() => {
    // ghi lại mọi chữ xuất hiện có "không còn trong lần quét" (thông báo tự tắt sau vài giây)
    window.__seen = [];
    new MutationObserver(() => { const t = document.body?.innerText ?? ""; if (/không còn trong lần quét mới/.test(t) && !window.__seen.length) window.__seen.push(t.match(/[^\n]*không còn trong lần quét mới[^\n]*/)?.[0] ?? "x"); })
      .observe(document, { subtree: true, childList: true, characterData: true });
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    const json = (status, body) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (/\/api\/market\/note-pins(\?|$)/.test(url)) {
      if (!pin) return json(404, { error: "tắt", disabled: true });
      if (req.method() === "GET") { kho.gets++; return json(200, { pins: kho.pins, updatedAt: kho.updatedAt }); }
      const b = JSON.parse(req.postData() || "{}");
      kho.puts.push(b);
      if ((b.baseUpdatedAt ?? null) !== kho.updatedAt) return json(409, { error: "xung đột", current: { pins: kho.pins, updatedAt: kho.updatedAt } });
      kho.pins = b.pins; kho.updatedAt = `2026-12-25T09:00:${String(++kho.n).padStart(2, "0")}.000Z`;
      return json(200, { pins: kho.pins, updatedAt: kho.updatedAt });
    }
    if (USER.test(url) || req.method() !== "GET") return json(404, {});
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (/\/api\/market\/features(\?|$)/.test(url) && r.ok()) return json(200, { ...(await r.json()), snPin: pin });
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-chart"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  await p.waitForTimeout(3000);
  const any = p.locator('input[placeholder^="Đổi mã"]:visible').first();
  await any.fill(SYM).catch(() => {}); await any.press("Enter").catch(() => {});
  await p.waitForTimeout(5000);
  await p.locator('[data-inspector-tab="notes"]').click().catch(() => {});
  const body = p.locator(".ws-inspector-body").first();
  await body.locator('[data-testid="pattern-notes"] li[data-note-id]').first().waitFor({ timeout: 60_000 }).catch(() => {});
  await p.waitForTimeout(2500);
  return { ctx, p, body, errs };
}
const chips = async (p) => ({
  drawn: await p.locator('[data-testid="note-drawn-chip"]').count(),
  drawnPinned: await p.locator('[data-testid="note-drawn-pinned"]').count(),
  pinChip: await p.locator('[data-testid="note-pin-chip"]').count(),
  drawnText: (await p.locator('[data-testid="note-drawn-chip"]').first().textContent().catch(() => "")) ?? "",
});

const browser = await chromium.launch();

// (5) cờ tắt
{
  const { ctx, body, errs } = await open(browser, { pin: false });
  check("tắt", (await body.locator('[data-testid="note-pin"]').count()) === 0 && kho.gets === 0 && kho.puts.length === 0, "không nút ghim, không gọi /note-pins (như main)");
  check("tắt", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

// (1) thiết bị A ghim thẻ đầu (đang mở sẵn)
let pinnedId = null, pinnedTitle = "", dailyId = null;
{
  const { ctx, p, body, errs } = await open(browser);
  const card = body.locator('li[data-note-id]:has([data-testid="note-pin"])').first();
  pinnedId = await card.getAttribute("data-note-id").catch(() => null);
  dailyId = await body.locator('li[data-note-id^="patterns:D:"]').first().getAttribute("data-note-id").catch(() => null);
  pinnedTitle = ((await card.locator("button[aria-expanded] .font-semibold").first().textContent().catch(() => "")) ?? "").split(" · ")[0].trim();
  await card.locator('[data-testid="note-pin"]').click().catch(() => {});
  await p.waitForTimeout(6000); // có thể chuyển khung tuần rồi vẽ
  const c = await chips(p);
  const put = kho.puts[kho.puts.length - 1];
  check("A", !!pinnedId && kho.pins[SYM]?.id === pinnedId, `ghim lưu theo tài khoản: ${SYM} → ${kho.pins[SYM]?.id ?? "—"}`);
  check("A", !!put && put.baseUpdatedAt === null && Object.keys(put.pins[SYM] ?? {}).sort().join() === "id,pinnedAt,source,timeframe,title", "PUT chỉ gửi khoá tham chiếu (id, nguồn, khung, tên, ngày ghim) + phiên bản gốc");
  check("A", c.drawn === 1 && c.drawnPinned === 1, `chart vẽ mô hình đã ghim, chip có dấu ghim (${c.drawnText.trim().slice(0, 80)})`);
  check("A", (await body.locator(`li[data-note-id="${pinnedId}"] [data-testid="note-pinned-badge"]`).count()) === 1, "thẻ có nhãn Đã ghim lên chart");
  check("A", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

// (2)(3) thiết bị B — máy mới, cùng tài khoản
{
  const { ctx, p, body, errs } = await open(browser);
  await p.waitForTimeout(3000);
  let c = await chips(p);
  const auto = c.drawnPinned === 1 ? "tự vẽ" : c.pinChip === 1 ? "chip khác khung" : "không thấy";
  check("B", c.drawnPinned === 1 || c.pinChip === 1, `mở lại trên máy mới: ${auto}`);
  if (c.pinChip === 1) { await p.locator('[data-testid="note-pin-open"]').click().catch(() => {}); await p.waitForTimeout(6000); c = await chips(p); check("B", c.drawnPinned === 1, "bấm 'xem' ở chip -> chuyển khung, vẽ mô hình đã ghim"); }
  await p.locator('[data-inspector-tab="notes"]').click().catch(() => {});
  await body.locator(`li[data-note-id="${pinnedId}"] button[aria-expanded="false"]`).first().click().catch(() => {});
  await p.waitForTimeout(500);
  await body.locator(`li[data-note-id="${pinnedId}"] [data-testid="note-pin"]`).click().catch(() => {});
  await p.waitForTimeout(2500);
  check("B", !kho.pins[SYM], `bỏ ghim -> kho của tài khoản không còn ${SYM}`);
  check("B", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

// (2b) ghim mô hình khung ngày (cùng khung chart mặc định) -> mở là tự vẽ, không cần bấm
if (dailyId) {
  kho.pins = { [SYM]: { id: dailyId, source: "patterns", timeframe: "D", title: "Mô hình ngày", pinnedAt: "2026-12-25T09:20:00.000Z" } };
  kho.updatedAt = "2026-12-25T09:20:00.000Z";
  const { ctx, p, errs } = await open(browser);
  await p.waitForTimeout(3000);
  const c = await chips(p);
  check("ngày", c.drawnPinned === 1 && c.pinChip === 0, `ghim khung ngày: mở chart là tự vẽ (${c.drawnText.trim().slice(0, 70)})`);
  check("ngày", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
} else console.log("· không có mô hình Pattern Scanner khung ngày để thử nhánh tự vẽ");

// (4) ghim trỏ mô hình không còn trong lần quét
{
  kho.pins = { [SYM]: { id: "patterns:D:KHONG_CON:2000-01-01", source: "patterns", timeframe: "D", title: "Mô hình cũ đã mất", pinnedAt: "2026-01-01T00:00:00.000Z" } };
  kho.updatedAt = "2026-12-25T09:30:00.000Z";
  const { ctx, p, errs } = await open(browser);
  await p.waitForTimeout(3000);
  const seen = await p.evaluate(() => window.__seen ?? []);
  check("mất", !kho.pins[SYM] && seen.length > 0, `tự bỏ ghim (kho: ${kho.pins[SYM] ? "còn" : "trống"}) + báo: ${seen[0] ?? "—"}`);
  check("mất", errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs[0]}` : ""}`);
  await ctx.close();
}

await browser.close();
console.log(`\n${SYM}: ${pinnedTitle} (${pinnedId})`);
console.log(results.every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT");
process.exit(results.every(Boolean) ? 0 : 1);
