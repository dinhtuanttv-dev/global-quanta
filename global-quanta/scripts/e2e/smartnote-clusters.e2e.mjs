// T-233 R2 + R3 — Smart Note gom mô hình chồng nhau + Độ chuẩn hình sau cờ FEATURE_SN_V3.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/smartnote-clusters.e2e.mjs <URL bản dựng> [thư mục ảnh] [mã]
// Gateway production chưa bật cờ → bản "bật" giả `snV3: true` trong /api/market/features (chỉ trong trình duyệt E2E).
// Kiểm (khổ 1920):
//   tắt: không có nút biến thể (thẻ lẫn chip) — như main.
//   bật: số thẻ / chip đại diện ≤ tắt; mở hết nhóm biến thể thì đủ đúng số thẻ / chip như khi tắt (không mất mô hình nào);
//        0 lỗi trang. In số cụm để biết mã đang xem có mô hình chồng nhau hay không.
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
const SYM = process.argv[4] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

async function run(browser, on) {
  const tag = on ? "bật" : "tắt";
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
  });
  const explainBodies = [];
  await ctx.route(GW, async (route) => {
    const req = route.request();
    if (req.method() === "POST" && /\/explain(\?|$)/.test(req.url())) explainBodies.push(req.postData() ?? "");
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (/\/api\/market\/features(\?|$)/.test(req.url()) && r.ok()) {
        const j = await r.json();
        return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ ...j, snV3: on }) });
      }
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-chart"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  await p.waitForTimeout(3000);
  if (SYM) {
    const any = p.locator('input[placeholder^="Đổi mã"]:visible').first();
    await any.fill(SYM).catch(() => {}); await any.press("Enter").catch(() => {});
    await p.waitForTimeout(4000);
  }
  await p.locator('[data-inspector-tab="notes"]').click().catch(() => {});
  const body = p.locator(".ws-inspector-body").first();
  await body.locator('[data-testid="pattern-notes"] li[data-note-id]').first().waitFor({ timeout: 60_000 }).catch(() => {});
  await body.locator('[data-testid="pring-insight"], [data-testid="pring-insight-error"]').first().waitFor({ timeout: 60_000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const count = async () => ({
    cards: await body.locator('[data-testid="pattern-notes"] li[data-note-id]').count(),
    chips: await body.locator('[data-testid="pring-main-list"] button[aria-pressed]:not([data-testid="pring-variants-toggle"])').count(),
    toggles: await body.locator('[data-testid="note-cluster-toggle"]').count(),
    chipToggle: await body.locator('[data-testid="pring-variants-toggle"]').count(),
    top: await body.locator('[data-testid="note-top-shape"]').count(),
    shapeChips: await body.locator('[data-testid="note-shape"]').count(),
    topText: (await body.locator('[data-testid="note-top-shape"]').first().textContent().catch(() => "")) ?? "",
  });
  const before = await count();
  if (OUT) await body.screenshot({ path: path.join(OUT, `smartnote-clusters-${on ? "on" : "off"}.png`) }).catch(() => {});
  // mở hết nhóm biến thể
  for (const t of await body.locator('[data-testid="note-cluster-toggle"][aria-expanded="false"]').all()) await t.click().catch(() => {});
  if (before.chipToggle) await body.locator('[data-testid="pring-variants-toggle"]').click().catch(() => {});
  await p.waitForTimeout(300);
  const after = await count();
  // R4: bấm AI diễn giải (POST bị chặn trong E2E -> giao diện phải báo lỗi tại chỗ, không gửi văn bản tự do)
  let ai = { btn: await body.locator('[data-testid="note-ai-explain-btn"]').count(), shown: false };
  if (ai.btn) {
    await body.locator('[data-testid="note-ai-explain-btn"]').click().catch(() => {});
    await body.locator('[data-testid="note-ai-explain-error"], [data-testid="note-ai-explain-result"]').first().waitFor({ timeout: 15_000 }).catch(() => {});
    ai.shown = (await body.locator('[data-testid="note-ai-explain-error"], [data-testid="note-ai-explain-result"]').count()) > 0;
  }
  await ctx.close();
  return { tag, before, after, errs, ai, explainBodies };
}

const browser = await chromium.launch();
const off = await run(browser, false);
const on = await run(browser, true);
await browser.close();
console.log(`  · tắt: ${off.before.cards} thẻ, ${off.before.chips} chip`);
console.log(`  · bật: ${on.before.cards} thẻ đại diện (${on.before.toggles} cụm), ${on.before.chips} chip (${on.before.chipToggle ? "có" : "không"} nút biến thể) → mở hết: ${on.after.cards} thẻ, ${on.after.chips} chip`);
check("tắt", off.before.toggles === 0 && off.before.chipToggle === 0, "không có nút biến thể (như main)");
check("tắt", off.before.cards > 0, `Smart Note có thẻ mô hình (${off.before.cards})`);
check("bật", on.before.cards <= off.before.cards && on.before.chips <= off.before.chips, "số thẻ / chip đại diện không nhiều hơn khi tắt");
check("bật", on.after.cards === off.before.cards, `mở hết biến thể → đủ ${off.before.cards} thẻ như khi tắt (${on.after.cards})`);
check("bật", on.after.chips === off.before.chips, `mở hết biến thể → đủ ${off.before.chips} chip như khi tắt (${on.after.chips})`);
check("tắt", off.before.top === 0 && off.before.shapeChips === 0, "R3: không có thẻ Chuẩn hình nhất / chip Chuẩn hình (như main)");
check("bật", on.before.top === 1 && on.before.shapeChips === on.after.cards, `R3: một thẻ Chuẩn hình nhất + chip trên mọi thẻ (${on.before.top} · ${on.before.shapeChips}/${on.after.cards})`);
check("bật", /không phải xác suất thắng/.test(on.before.topText) && /Mô tả, chưa kiểm định/.test(on.before.topText), "R3: thẻ đầu ghi rõ không phải xác suất thắng + Mô tả, chưa kiểm định");
console.log(`  · thẻ đầu: ${on.before.topText.replace(/\s+/g, " ").slice(0, 160)}`);
check("tắt", off.ai.btn === 0 && off.explainBodies.length === 0, "R4: không có nút AI diễn giải, không gọi /explain (như main)");
check("bật", on.ai.btn === 1 && on.ai.shown, "R4: có nút AI diễn giải; bấm xong hiện kết quả hoặc lỗi tại chỗ");
check("bật", on.explainBodies.length === 1 && (() => { try { const b = JSON.parse(on.explainBodies[0]); return Object.keys(b).join() === "ids" && b.ids.length >= 1 && b.ids.length <= 3; } catch { return false; } })(), `R4: chỉ gửi {ids} (1–3 id): ${on.explainBodies[0] ?? "—"}`);
check("tắt", off.errs.length === 0, `0 lỗi trang${off.errs.length ? `: ${off.errs[0]}` : ""}`);
check("bật", on.errs.length === 0, `0 lỗi trang${on.errs.length ? `: ${on.errs[0]}` : ""}`);
console.log(fails.length ? `\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
