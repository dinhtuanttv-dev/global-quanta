// T-231 S6 — nhãn sóng Elliott trên mô hình Pattern Scanner v2 (chart + Smart Note), sau cờ FEATURE_PSV2_EW.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/pattern-waves.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Gateway production chưa bật cờ → bản "bật" giả `psv2Ew: true` trong /api/market/features (chỉ trong trình duyệt E2E).
// Kiểm:
//   cờ tắt: Smart Note không có thẻ Đếm sóng; chip mô hình trên chart không có nút "Nhãn: …" (như main).
//   cờ bật: thẻ mô hình mở có thẻ Đếm sóng hoặc lời giải thích không khớp; ít nhất một mẫu đếm được; vẽ lên chart → nút "Nhãn: Sóng",
//           bấm → "Nhãn: Đỉnh/Đáy" và lưu localStorage; 0 lỗi trang, 0 tràn ngang. Khổ 1920 và 390.
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] || null;
// Tuỳ chọn: mã khác mã mặc định (VD VRE có tam giác đủ E để kiểm chuông "E hoàn tất" bấm được).
const SYM = process.argv[4] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

async function openSmartNote(p, W) {
  const more = p.locator('[data-testid="mobile-more"]');
  if (W < 768 && await more.count()) await more.first().click().catch(() => {});
  const snTab = p.getByRole("tab", { name: /Smart Note/ }).or(p.getByRole("button", { name: /^Smart Note$/ })).first();
  if (await snTab.count()) await snTab.click().catch(() => {});
  const snOpen = p.locator('[data-testid="smart-note-open"]').first();
  if (await snOpen.count()) await snOpen.click().catch(() => {});
  const cards = p.locator('[data-testid="pattern-notes"]:visible li[data-note-source="patterns"]');
  await cards.first().waitFor({ timeout: 60_000 }).catch(() => {});
  return cards;
}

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
  await p.waitForTimeout(3000);
  if (SYM) {
    const any = p.locator('input[placeholder^="Đổi mã"]:visible').first();
    await any.fill(SYM).catch(() => {}); await any.press("Enter").catch(() => {});
    await p.waitForTimeout(4000);
  }
  const cards = await openSmartNote(p, W);
  const n = await cards.count();
  check(tag, n > 0, `Smart Note có mô hình Pattern Scanner v2 (${n})`);

  // Duyệt từng thẻ: mở, ghi lại thẻ Đếm sóng / không khớp.
  let counted = -1, seen = 0, exempt = 0;
  const ewBars = [];
  for (let k = 0; k < n; k++) {
    const li = cards.nth(k);
    if ((await li.locator("button[aria-expanded]").first().getAttribute("aria-expanded")) !== "true") await li.locator("button[aria-expanded]").first().click();
    await p.waitForTimeout(300);
    const wv = li.locator('[data-testid="note-waves"]'), mm = li.locator('[data-testid="note-waves-mismatch"]');
    const hasW = (await wv.count()) > 0, hasM = (await mm.count()) > 0;
    // Chữ nhật (A-B-C / W-X-Y, thử) không có lời giải thích "không khớp" -> không tính vào mẫu số.
    const tpl = await li.getAttribute("data-note-template");
    if (!/TRIANGLE|WEDGE|BROAD/.test(tpl ?? "")) exempt++;
    if (hasW || hasM) seen++;
    if (hasW && counted < 0) counted = k;
    const what = hasW ? `đếm: ${(await li.locator('[data-testid="note-waves-seq"]').innerText()).trim()}` : hasM ? `không khớp: ${(await mm.innerText()).replace(/\s+/g, " ").slice(0, 110)}` : "không thẻ sóng";
    console.log(`   thẻ ${k} (${await li.getAttribute("data-note-template")}): ${what}`);
    if (hasW) ewBars.push(li);
  }
  // T-231: chuông Elliott (E hoàn tất / cú đẩy chạm mục tiêu) trong thanh "Gắn cảnh báo lên chart".
  const ewTotal = await p.locator('[data-testid="pattern-notes"]:visible [data-testid="note-alert-ew"]').count();
  if (!EW) check(tag, ewTotal === 0, "cờ tắt: không có chuông Elliott");
  else if (ewBars.length) {
    const li = ewBars[0], bar = li.locator('[data-testid="note-alert-ew"]');
    // Smart Note chỉ mở một thẻ một lúc -> mở lại thẻ đếm được.
    if ((await li.locator("button[aria-expanded]").first().getAttribute("aria-expanded")) !== "true") { await li.locator("button[aria-expanded]").first().click(); await p.waitForTimeout(400); }
    check(tag, (await bar.count()) === 1, "thẻ đếm được sóng có nhóm chuông Elliott");
    const done = bar.locator('[data-alert-role="ewDone"]'), tgt = bar.locator('[data-alert-role="ewTarget"]');
    const dTxt = (await done.count()) ? (await done.innerText()).trim() : "", tTxt = (await tgt.count()) ? (await tgt.innerText()).trim() : "";
    console.log(`   chuông Elliott: [${dTxt}${(await done.isDisabled().catch(() => true)) ? " · khoá" : ""}] [${tTxt}${(await tgt.isDisabled().catch(() => true)) ? " · khoá" : ""}]`);
    check(tag, /hoàn tất/.test(dTxt) && tTxt.length > 0, "có nút E hoàn tất + nút mục tiêu");
    if ((await done.count()) && !(await done.isDisabled())) {
      await done.click(); await p.waitForTimeout(500);
      const ls = await p.evaluate(() => localStorage.getItem("gq.priceAlerts.v1") ?? "");
      check(tag, (await done.getAttribute("aria-pressed")) === "true" && /"role":"ewDone"/.test(ls), "bấm E hoàn tất -> đã gắn, lưu trên máy (role ewDone)");
      if (OUT) { await li.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, `pattern-waves-alert-${W}.png`) }); }
    } else console.log(`   (E hoàn tất đang khoá: ${(await done.getAttribute("title")) ?? ""}; không bấm)`);
  }
  if (!EW) check(tag, seen === 0, "cờ tắt: không có thẻ Đếm sóng nào");
  else {
    check(tag, seen >= n - exempt, `cờ bật: mọi thẻ tam giác / nêm / mở rộng có Đếm sóng hoặc giải thích không khớp (${seen}/${n - exempt})`);
    check(tag, counted >= 0, "ít nhất một mẫu đếm được sóng");
  }

  // Vẽ lên chart (mẫu đếm được khi cờ bật, mẫu đầu khi tắt).
  const pick = cards.nth(Math.max(0, counted));
  if ((await pick.locator("button[aria-expanded]").first().getAttribute("aria-expanded")) !== "true") await pick.locator("button[aria-expanded]").first().click();
  if (OUT && EW) { await pick.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, `pattern-waves-note-${W}.png`) }); }
  await pick.locator('[data-testid="note-draw"]').click();
  // Điện thoại: Smart Note nằm trong bảng "Thêm" che chart — đóng bảng (Esc) trước khi xem chip (hành vi có sẵn, không thuộc T-231).
  if (await p.locator('[data-testid="sheet-more"][open]').count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(500); }
  const chip = p.locator('[data-testid="note-drawn-chip"]').first();
  await chip.waitFor({ timeout: 20_000 }).catch(() => {});
  check(tag, (await chip.count()) > 0, "chip mô hình hiện trên chart");
  const tg = p.locator('[data-testid="pattern-waves-toggle"]');
  if (!EW) check(tag, (await tg.count()) === 0, "cờ tắt: không có nút Nhãn");
  else {
    check(tag, (await tg.count()) === 1 && (await tg.innerText()).trim() === "Nhãn: Sóng", `nút "Nhãn: Sóng" (${(await tg.count()) ? await tg.innerText() : "không có"})`);
    if (OUT) { await chip.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(800); await p.locator('[data-testid="ta-chart"]').first().screenshot({ path: path.join(OUT, `pattern-waves-chart-song-${W}.png`) }); }
    if (await tg.count()) {
      await tg.click();
      await p.waitForTimeout(500);
      const ls = await p.evaluate(() => localStorage.getItem("gq.ta.patternWaves"));
      check(tag, (await tg.innerText()).trim() === "Nhãn: Đỉnh/Đáy" && ls != null && /false|0/.test(ls), `bấm → "Nhãn: Đỉnh/Đáy", localStorage=${ls}`);
      if (OUT) await p.locator('[data-testid="ta-chart"]').first().screenshot({ path: path.join(OUT, `pattern-waves-chart-dinhday-${W}.png`) });
      await tg.click();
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
