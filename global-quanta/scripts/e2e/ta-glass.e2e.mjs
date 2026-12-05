// Tab Kỹ thuật — chuẩn "kính tối" (T-011, docs/quanta-ui-v2/01 §7), 2 khổ (1920, 390), cả 2 tab con.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/ta-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// P1 + P2 + P3. Kiểm: gốc .ta-glass + nền xám than; chữ Outfit đã nạp và đang dùng; tab con viên thuốc (đang chọn có nền, không gạch chân);
//       số trong bảng vẫn IBM Plex Mono; menu chính KHÔNG đổi phông / nền; 0 lỗi trang; 0 tràn ngang. Đếm chữ < 11px (báo, chưa chặn — P2–P5).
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

  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="ta-glass-root"]').waitFor({ timeout: 90_000 });
  await p.waitForTimeout(6000);
  const s = await p.evaluate(async () => {
    await document.fonts.ready;
    const root = document.querySelector('[data-testid="ta-glass-root"]');
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const sel = document.querySelector('[data-testid="ta-subtab-analysis"]');
    const nav = document.querySelector(".main-nav .m-tab") ?? document.querySelector(".main-nav");
    const small = [...root.querySelectorAll("*")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.offsetParent !== null && parseFloat(cs(e).fontSize) < 11);
    return {
      bg: cs(root).backgroundColor, img: cs(root).backgroundImage.slice(0, 40), font: cs(root).fontFamily,
      outfit: [...document.fonts].filter((f) => f.family.replace(/"/g, "") === "Outfit" && f.status === "loaded").map((f) => f.weight).join(","),
      selBg: cs(sel).backgroundColor, selBorderBottom: cs(sel).borderBottomColor, selRadius: cs(sel).borderTopLeftRadius, selFont: cs(sel).fontFamily,
      navFont: nav ? cs(nav).fontFamily : "", navBg: nav ? cs(document.querySelector(".main-nav")).backgroundImage.slice(0, 30) : "",
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      small: small.length, smallEx: [...new Set(small.slice(0, 6).map((e) => `${e.className || e.tagName}`.slice(0, 40)))],
    };
  });
  check(W, s.bg === "rgb(7, 11, 14)" && s.img.startsWith("radial-gradient"), `nền xám than + vệt sáng (${s.bg})`);
  check(W, /Outfit/.test(s.font) && s.outfit.length > 0, `chữ Outfit đang dùng và đã nạp (nét ${s.outfit || "—"})`);
  check(W, s.selBg !== "rgba(0, 0, 0, 0)" && parseFloat(s.selRadius) >= 14, `tab con đang chọn là viên thuốc (nền ${s.selBg}, bo ${s.selRadius})`);
  check(W, /Outfit/.test(s.selFont), "tab con dùng Outfit");
  check(W, !/Outfit/.test(s.navFont), `menu chính giữ phông cũ (${s.navFont.slice(0, 24)})`);
  check(W, s.overflow <= 1, `không tràn ngang (${s.overflow}px)`);
  console.log(`  · [${W}] chữ < 11px còn ${s.small} phần tử (xử lý ở P2–P5): ${s.smallEx.join(" | ")}`);
  // P2: khung chart = thẻ kính; chú giải nổi kính (giá vẫn mono); nút đang bật không còn xanh; thẻ chi tiết nhãn IN HOA.
  const f2 = await p.evaluate(() => {
    const cs = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e) : null; };
    const canvas = cs(".ws-canvas"), legend = cs(".ws-legend"), on = document.querySelector('.ws-btn[aria-pressed="true"]'), lbl = cs(".ws-card .ta-label");
    const blue = /79, 142, 247|121, 168, 255/;
    return {
      canvasR: canvas?.borderTopLeftRadius, canvasBg: canvas?.backgroundImage.slice(0, 15) ?? "", canvasShadow: !!canvas && canvas.boxShadow.includes("inset"),
      legendBlur: legend ? (legend.backdropFilter || legend.webkitBackdropFilter || "") : "", legendFont: legend?.fontFamily ?? "",
      onColor: on ? getComputedStyle(on).color + " / " + getComputedStyle(on).backgroundColor : "(không có nút bật)", onBlue: on ? blue.test(getComputedStyle(on).color + getComputedStyle(on).backgroundColor) : false,
      label: lbl ? `${lbl.textTransform} ${lbl.letterSpacing} ${lbl.fontSize}` : "(không thấy)",
    };
  });
  check(W, f2.canvasR === "22px" && f2.canvasBg.startsWith("linear-gradient") && f2.canvasShadow, `khung chart là thẻ kính (bo ${f2.canvasR}, ${f2.canvasBg})`);
  check(W, /blur/.test(f2.legendBlur) && /IBM Plex Mono/.test(f2.legendFont), `chú giải nổi kính, giá mono (${f2.legendBlur})`);
  check(W, !f2.onBlue, `nút đang bật không còn xanh (${f2.onColor})`);
  if (W >= 1100) check(W, /uppercase/.test(f2.label), `nhãn thẻ chi tiết IN HOA giãn chữ (${f2.label})`);
  if (OUT) await p.screenshot({ path: path.join(OUT, `ta-glass-analysis-${W}.png`), fullPage: false });

  // P3: đếm điểm ảnh thật trên canvas chart. Nến: còn xanh lá + đỏ (hàng rào 1). Kiểu đường: có trắng sáng, KHÔNG còn xanh TradingView #2962FF.
  const px = () => p.evaluate(() => {
    const cs = [...document.querySelectorAll('[data-testid="ta-chart"] canvas')];
    let white = 0, green = 0, red = 0, blue = 0;
    for (const c of cs) {
      if (!c.width || !c.height) continue;
      let d; try { d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; } catch { continue; }
      for (let i = 0; i < d.length; i += 16) {
        const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (a < 200) continue;
        if (r > 225 && g > 225 && b > 225) white++;
        else if (g > 170 && r < 120 && b > 110 && b < 190) green++;
        else if (r > 220 && g < 140 && b > 100 && b < 160) red++;
        else if (b > 220 && r < 70 && g > 80 && g < 120) blue++;
      }
    }
    return { white, green, red, blue };
  });
  const candle = await px();
  check(W, candle.green > 50 && candle.red > 50, `nến vẫn xanh lá / đỏ (xanh ${candle.green}, đỏ ${candle.red})`);
  const ct = p.locator('[data-testid="charttype-btn"]');
  if (await ct.isVisible().catch(() => false)) {
    await ct.click();
    await p.locator('[data-charttype="line"]').click();
    await p.waitForTimeout(1200);
    const line = await px();
    check(W, line.white > candle.white + 200 && line.blue === 0, `kiểu đường: trắng phát sáng (trắng ${candle.white} → ${line.white}), không còn xanh #2962FF (${line.blue})`);
    if (OUT) await p.screenshot({ path: path.join(OUT, `ta-glass-line-${W}.png`), fullPage: false });
    await ct.click();
    await p.locator('[data-charttype="candle"]').click();
    await p.waitForTimeout(600);
  } else console.log(`  · [${W}] không có nút kiểu biểu đồ ở khổ này — bỏ qua kiểm kiểu đường`);

  await p.locator('[data-testid="ta-subtab-filters"]').click();
  await p.locator('[data-testid="convergence-row"], [data-testid="ta-filters-pane"]').first().waitFor({ timeout: 60_000 }).catch(() => {});
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters&screener=convergence`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="convergence-row"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  const f = await p.evaluate(() => {
    const num = document.querySelector('[data-testid="convergence-row"] span.font-mono');
    return { mono: num ? getComputedStyle(num).fontFamily : "", rows: document.querySelectorAll('[data-testid="convergence-row"]').length, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  check(W, f.rows > 0, `bảng Hợp lưu có dòng (${f.rows})`);
  check(W, /IBM Plex Mono/.test(f.mono), `số trong bảng vẫn IBM Plex Mono (${f.mono.slice(0, 24)})`);
  check(W, f.overflow <= 1, `tab Bộ Lọc không tràn ngang (${f.overflow}px)`);
  // P3: vòng cung kính ở bảng chuyên sâu (ScoreRing) — mở dòng đầu.
  const deepBtn = p.locator('[data-testid="convergence-row"] button[aria-label^="Phân tích chuyên sâu"]').first();
  if (await deepBtn.count()) {
    await deepBtn.click();
    const ring = p.locator('[data-testid="score-ring"]').first();
    await ring.waitFor({ timeout: 30_000 }).catch(() => {});
    const r = await ring.evaluate((el) => ({ label: el.getAttribute("aria-label"), value: !!el.querySelector('[data-part="value"]'), w: el.getBoundingClientRect().width })).catch(() => null);
    check(W, !!r && /^Điểm \d+\/100, hạng/.test(r.label ?? "") && r.value && r.w > 60, `vòng cung kính điểm Hợp lưu (${r ? r.label : "không thấy"})`);
    if (OUT) await ring.screenshot({ path: path.join(OUT, `ta-glass-ring-${W}.png`) }).catch(() => {});
  }
  if (OUT) await p.screenshot({ path: path.join(OUT, `ta-glass-filters-${W}.png`), fullPage: false });
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}` : "\nĐẠT tất cả.");
process.exit(fails.length ? 1 : 0);
