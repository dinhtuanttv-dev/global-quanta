// Tab Kỹ thuật — chuẩn "kính tối" (T-011, docs/quanta-ui-v2/01 §7), 2 khổ (1920, 390), cả 2 tab con.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/ta-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// P1–P5. Kiểm: gốc .ta-glass + nền xám than; chữ Outfit đã nạp và đang dùng; tab con viên thuốc (đang chọn có nền, không gạch chân);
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
      legendBlur: legend ? (legend.backdropFilter || legend.webkitBackdropFilter || "none") : "", legendFont: legend?.fontFamily ?? "",
      legendBox: legend ? `${legend.backgroundColor} | viền ${legend.borderTopWidth} | đệm ${legend.paddingLeft} | chuột ${legend.pointerEvents}` : "",
      legendBare: !!legend && /rgba\(0, 0, 0, 0\)|transparent/.test(legend.backgroundColor) && legend.borderTopWidth === "0px" && legend.pointerEvents === "none" && legend.paddingLeft === "0px",
      paneBare: [...document.querySelectorAll(".ws-pane-title")].every((e) => { const c = getComputedStyle(e); return /rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor) && c.borderTopWidth === "0px" && c.pointerEvents === "none"; }),
      paneCount: document.querySelectorAll(".ws-pane-title").length,
      onColor: on ? getComputedStyle(on).color + " / " + getComputedStyle(on).backgroundColor : "(không có nút bật)", onBlue: on ? blue.test(getComputedStyle(on).color + getComputedStyle(on).backgroundColor) : false,
      label: lbl ? `${lbl.textTransform} ${lbl.letterSpacing} ${lbl.fontSize}` : "(không thấy)",
    };
  });
  check(W, f2.canvasR === "22px" && f2.canvasBg.startsWith("linear-gradient") && f2.canvasShadow, `khung chart là thẻ kính (bo ${f2.canvasR}, ${f2.canvasBg})`);
  // 05/12: chú giải kiểu TradingView — chữ nổi thẳng trên canvas, không nền / viền / blur, không bắt chuột; giá vẫn mono.
  check(W, f2.legendBare && !/blur/.test(f2.legendBlur) && /IBM Plex Mono/.test(f2.legendFont), `chú giải không hộp, giá mono (${f2.legendBox}, blur ${f2.legendBlur})`);
  check(W, f2.paneBare, `tiêu đề ${f2.paneCount} pane chỉ báo không nền / viền, không bắt chuột`);
  check(W, !f2.onBlue, `nút đang bật không còn xanh (${f2.onColor})`);
  if (W >= 1100) check(W, /uppercase/.test(f2.label), `nhãn thẻ chi tiết IN HOA giãn chữ (${f2.label})`);
  if (W >= 1100) {
    const btn = p.locator(".ws-pane-title button, .ws-legend-row button").first();
    if (await btn.count()) {
      await p.mouse.move(5, 5); await p.waitForTimeout(250);
      const o0 = await btn.evaluate((e) => getComputedStyle(e).opacity);
      const sb = await p.locator(".ws-stage").boundingBox();
      await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.waitForTimeout(250);
      const o1 = await btn.evaluate((e) => getComputedStyle(e).opacity);
      check(W, o0 === "0" && o1 === "1", `nút ⚙ / × trên chú giải chỉ hiện khi rê vào chart (${o0} → ${o1})`);
    } else console.log(`  · [${W}] không có pane / chỉ báo mở — bỏ qua kiểm nút hiện khi rê`);
  }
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

  // P4: dải 4 chỉ số = số thật của nến cuối (so với ô giá trên thanh đầu); thẻ "Tóm tắt phiên" ở tab Tổng quan (khổ rộng).
  const k4 = await p.evaluate(() => {
    const strip = document.querySelector('[data-testid="session-kpis"]');
    if (!strip) return null;
    const v = (id) => strip.querySelector(`[data-kpi="${id}"] .ta-kpi-val`)?.textContent ?? "";
    const val = strip.querySelector(".ta-kpi-val"), cs = val ? getComputedStyle(val) : null;
    const r = strip.getBoundingClientRect(), stage = document.querySelector(".ws-stage")?.getBoundingClientRect(), insp = document.querySelector('[data-testid="ws-inspector"]')?.getBoundingClientRect();
    return { cells: strip.querySelectorAll("[data-kpi]").length, close: v("close"), vol: v("vol"), atr: v("atr"), quote: document.querySelector('[data-testid="ws-quote"]')?.textContent ?? "",
      font: cs ? `${cs.fontSize} ${cs.fontWeight} ${cs.fontFamily.split(",")[0]}` : "", cols: getComputedStyle(strip).gridTemplateColumns.split(" ").length,
      stageBottom: stage ? Math.round(stage.bottom) : 0, h: Math.round(r.height), gap: parseFloat(getComputedStyle(strip.parentElement).rowGap) || 0,
      dl: stage ? Math.round(r.left - stage.left) : 99, dr: stage ? Math.round(r.right - stage.right) : 99, inspL: insp && insp.width ? Math.round(insp.left) : null, right: Math.round(r.right),
      sub: (strip.querySelector('[data-kpi="vol"]')?.getAttribute("title") ?? "") };
  });
  check(W, !!k4 && k4.cells === 3, `dải KPI 3 ô, không còn ô Đóng cửa (${k4 ? k4.cells : "không thấy"})`);
  if (k4) {
    const num = (t) => Number((t.match(/[\d.]+(,\d+)?/)?.[0] ?? "").replace(/\./g, "").replace(",", "."));
    const qc = num(k4.quote);
    check(W, qc > 0 && k4.close === "", `giá chỉ hiện một nơi — thanh đầu (${k4.quote})`);
    check(W, /[\d]/.test(k4.vol) && /%/.test(k4.atr), `KL/TB20 + ATR có số thật (${k4.vol} · ${k4.atr})`);
    // 05/12 chuẩn TradingView: một dòng mảnh, số 13px mono nét 500 (hàng rào 2), căn đúng cột chart, chi tiết phụ trong tooltip.
    check(W, /^13px 500 "?IBM Plex Mono/.test(k4.font), `số KPI 13px mono nét 500 (${k4.font})`);
    check(W, k4.cols === (W >= 760 ? 3 : 2), `${k4.cols} cột ở khổ ${W}`);
    if (W >= 760) check(W, k4.h >= 32 && k4.h <= 38, `dải KPI một dòng cao ${k4.h}px (32–38)`);
    check(W, Math.abs(k4.dl) <= 1 && Math.abs(k4.dr) <= 1, `dải KPI thẳng mép chart (lệch trái ${k4.dl}px, phải ${k4.dr}px)`);
    if (k4.inspL != null) check(W, k4.right <= k4.inspL, `dải KPI không tràn sang bảng chi tiết (phải ${k4.right} ≤ ${k4.inspL})`);
    check(W, /KL .*TB20/.test(k4.sub), `tooltip giữ chi tiết KL / TB20 (${k4.sub.split("\n")[1] ?? ""})`);
    console.log(`  · [${W}] đáy chart ${k4.stageBottom}px (trước 05/12 ≈ 1088 ở 1920×1200)`);
  }
  const brief = p.locator('[data-testid="session-brief"]');
  if (await brief.isVisible().catch(() => false)) {
    const b = await brief.evaluate((el) => ({ text: el.querySelector('[data-testid="brief-text"]')?.textContent ?? "", spark: !!el.querySelector('[data-testid="brief-spark"]'),
      metal: getComputedStyle(el.querySelector(".ta-btn-metal") ?? el).backgroundImage.includes("gradient"), blur: getComputedStyle(el).backdropFilter || "none",
      pad: getComputedStyle(el).paddingLeft }));
    check(W, parseFloat(b.pad) >= 12, `thẻ tóm tắt có đệm trong (${b.pad})`);
    check(W, /Wyckoff|Động lượng/.test(b.text) && b.spark && b.metal, `thẻ Tóm tắt phiên: chữ từ số liệu, đường giá 20 nến, nút kim loại`);
    check(W, !/blur/.test(b.blur), `thẻ tóm tắt không blur lồng (hàng rào 4: ${b.blur})`);
    // T-233: nút AI gọi AI ngay tại Tổng quan (không chuyển tab); chưa đăng nhập thì hiện lỗi tại chỗ.
    await p.locator('[data-testid="brief-ai"]').click();
    await p.locator('[data-testid="overview-ai"]').waitFor({ timeout: 60_000 }).catch(() => {});
    const stay = await p.locator('[data-inspector-tab="overview"][aria-selected="true"]').isVisible().catch(() => false);
    const aiOut = await p.locator('[data-testid="overview-ai"]').isVisible().catch(() => false);
    check(W, stay && aiOut, "nút Tóm tắt bằng AI trả kết quả / lỗi ngay ở Tổng quan, không chuyển tab");
    const obHere = await p.locator('[data-testid="inspector-overview"] [data-testid="smart-note-ob"]').count();
    check(W, obHere === 1, `Order Block gần giá nằm ở Tổng quan (${obHere})`);
    await p.locator('[data-inspector-tab="notes"]').click();
    const leftover = await p.locator('.ws-inspector-body [data-testid="smart-note-summary"], .ws-inspector-body [data-testid="smart-note-ob"], .ws-inspector-body [data-testid="smart-note-ai-btn"]').count();
    check(W, leftover === 0, `Smart Note không còn tóm tắt chỉ báo / OB / nút AI chỉ báo (${leftover})`);
    if (OUT) await brief.screenshot({ path: path.join(OUT, `ta-glass-brief-${W}.png`) }).catch(() => {});
    await p.locator('[data-inspector-tab="overview"]').click().catch(() => {});
    if (OUT) await p.locator('[data-testid="session-brief"]').screenshot({ path: path.join(OUT, `ta-glass-brief-${W}.png`) }).catch(() => {});
  } else if (W >= 1100) check(W, false, "không thấy thẻ Tóm tắt phiên ở bảng chi tiết");
  if (OUT && k4) await p.locator('[data-testid="session-kpis"]').screenshot({ path: path.join(OUT, `ta-glass-kpis-${W}.png`) }).catch(() => {});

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

  // P5: cả 7 bộ lọc — một vỏ kính chung (viền trung tính, không xanh / cam), mã cổ phiếu chữ trắng.
  for (const key of ["pattern", "convergence", "golden", "camslim", "base-breakout", "sepa", "aichart"]) {
    await p.locator(`[data-subtab="${key}"]`).click();
    const panel = p.locator('[data-testid="ta-filters-pane"] .ta-filter-panel').first();
    await panel.waitFor({ timeout: 60_000 }).catch(() => {});
    await p.locator('[data-testid="ta-filters-pane"] .ta-filter-panel tbody tr, [data-testid="cv-hero"]').first().waitFor({ timeout: 45_000 }).catch(() => {});
    const r = await p.evaluate(() => {
      const el = document.querySelector('[data-testid="ta-filters-pane"] .ta-filter-panel');
      if (!el) return null;
      const cs = getComputedStyle(el), rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const [r, g, b] = rgb(cs.borderTopColor);
      const tick = el.querySelector('button[aria-label^="Phân tích chuyên sâu"], [data-testid="cv-hero"] .text-lg');
      const [tr, tg, tb] = tick ? rgb(getComputedStyle(tick).color) : [];
      return { border: cs.borderTopColor, neutral: Math.max(Math.abs(r - g), Math.abs(g - b)) <= 12, radius: cs.borderTopLeftRadius, pad: cs.paddingLeft,
        tick: tick ? `${tick.textContent.trim().slice(0, 8)} ${getComputedStyle(tick).color}` : "", tickWhite: tick ? (/^oklch/.test(getComputedStyle(tick).color) ? tr >= 0.9 && tg <= 0.03 : Math.min(tr, tg, tb) >= 215 && Math.max(Math.abs(tr - tg), Math.abs(tg - tb)) <= 12) : null };
    });
    check(W, !!r && r.neutral && /^(22|18)px$/.test(r.radius) && parseFloat(r.pad) >= 12, `[${key}] vỏ kính chung (viền ${r?.border}, bo ${r?.radius}, đệm ${r?.pad})`);
    if (r && r.tickWhite !== null) check(W, r.tickWhite, `[${key}] mã cổ phiếu chữ trắng (${r.tick})`);
    else console.log(`  · [${W}] [${key}] chưa có dòng dữ liệu để kiểm màu mã`);
    await p.waitForTimeout(1000);
    const sel = await p.evaluate(() => [...document.querySelectorAll('[data-testid="ta-filter-tabs"] [aria-selected="true"]')].map((e) => e.getAttribute("data-subtab")).join(","));
    const lit = await p.evaluate(() => [...document.querySelectorAll('[data-testid="ta-filter-tabs"] [data-subtab]')].filter((e) => !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)).map((e) => e.getAttribute("data-subtab")).join(","));
    check(W, sel === key && lit === key, `[${key}] đúng tab đang chọn, chỉ tab đó có nền (aria-selected: ${sel}; có nền: ${lit})`);
    if (OUT && W >= 1100) await p.screenshot({ path: path.join(OUT, `ta-glass-p5-${key}.png`), fullPage: false });
  }
  check(W, errs.length === 0, `0 lỗi trang${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}` : "\nĐẠT tất cả.");
process.exit(fails.length ? 1 : 0);
