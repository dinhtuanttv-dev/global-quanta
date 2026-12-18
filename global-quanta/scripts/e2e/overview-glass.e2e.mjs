// OG0 + OG1 (05/12/2026, docs/overview-glass/00 §2–3 phương án C): tab Tổng quan trên chủ đề kính dùng chung (.q-glass) + bảng giá chuẩn bảng điện VN — 2 khổ (1920, 390).
// OG1: thứ tự TC · Trần · Sàn; có Tổng GT + ĐTNN Mua/Bán; KL bước giá cùng màu giá; ghi đơn vị; không còn chấm biên cao–thấp.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/overview-glass.e2e.mjs <URL bản dựng> [thư mục ảnh]
// Kiểm: gốc có .q-glass + nền than; tab con viên thuốc 1 hàng; bảng giá đủ cột (Smart không bị cắt ở 1920); màu bảng điện giữ nguyên
//       (TC vàng, trần tím, sàn xanh lơ); tiêu đề bảng nền đặc; số mono; 0 tràn ngang; 0 lỗi trang. Dữ liệu thật qua Gateway (chỉ GET), phiên giả.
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
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=tong-quan&view=bang`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="scan-panel"]').waitFor({ timeout: 90_000 });
  const tabs = p.locator('[data-testid="scan-cmd"] [role="tab"]');
  for (let i = 0; i < await tabs.count(); i++) if (/Bảng giá/.test(await tabs.nth(i).innerText())) await tabs.nth(i).click();
  await p.locator(".board-table tbody tr[data-ticker]").first().waitFor({ timeout: 60_000 });
  await p.waitForTimeout(2500);
  const m = await p.evaluate(() => {
    const root = document.querySelector('[data-testid="overview-tab"]'), cs = getComputedStyle(root);
    const tabs = document.querySelector('[data-testid="overview-tabs"]'), tabBtns = [...tabs.querySelectorAll('[role="tab"]')];
    const active = tabs.querySelector('[aria-selected="true"]');
    const frame = document.querySelector('[data-testid="scan-frame"]').getBoundingClientRect();
    const ths = [...document.querySelectorAll(".board-table thead th")], lastR = Math.max(0, ...ths.map((t) => t.getBoundingClientRect().right));
    const head = document.querySelector(".board-table thead th"), row = document.querySelector(".board-table tbody tr[data-ticker]");
    const refTh = ths.find((t) => t.textContent.trim() === "TC");
    const num = row?.querySelector("td.num");
    const heads = ths.map((t) => t.textContent.trim());
    const rowsWithBid = [...document.querySelectorAll(".board-table tbody tr[data-ticker]")].map((r) => [...r.querySelectorAll("td")]).filter((c) => c.length >= 20 && c[9].textContent.trim());
    const volColorOk = rowsWithBid.slice(0, 10).every((c) => c[9].style.color === c[8].style.color && c[14].style.color === c[13].style.color);
    return {
      glass: root.classList.contains("q-glass"), bg: cs.backgroundColor, font: cs.fontFamily.split(",")[0],
      tabsRows: new Set(tabBtns.map((b) => Math.round(b.getBoundingClientRect().top))).size, activeRadius: active ? getComputedStyle(active).borderRadius : "",
      narrow: document.querySelector(".board-table thead th:nth-child(2)")?.textContent.trim() === "Giá",
      lastRight: Math.round(lastR), frameRight: Math.round(frame.right), scrollW: document.querySelector('[data-testid="scan-frame"]').scrollWidth - document.querySelector('[data-testid="scan-frame"]').clientWidth,
      headBg: head ? getComputedStyle(head).backgroundColor : "", refColor: refTh ? getComputedStyle(refTh).color : "",
      order: heads.slice(1, 4).join("·"), hasGt: heads.includes("Tổng GT"), hasNn: heads.includes("ĐTNN") && heads.includes("Mua") && heads.includes("Bán"),
      volColorOk, bidRows: rowsWithBid.length, units: document.querySelector('[data-testid="board-units"]')?.textContent ?? "", hlTrack: document.querySelectorAll(".hl-track").length,
      numFont: num ? getComputedStyle(num).fontFamily.split(",")[0] : "", overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  // PR-3 (18/12/2026): đơn vị + chú giải màu nằm trong menu Hiển thị.
  await p.locator('[data-testid="board-display"]').click();
  m.units = (await p.locator('[data-testid="board-units"]').textContent()) ?? "";
  await p.keyboard.press("Escape");
  console.log(`[${W}] ${JSON.stringify(m)}`);
  if (OUT) await p.screenshot({ path: path.join(OUT, `overview-glass-${W}.png`) });
  check(W, m.glass, "gốc tab Tổng quan có .q-glass");
  check(W, m.bg === "rgb(7, 11, 14)", `nền than #070b0e (${m.bg})`);
  check(W, /Outfit/.test(m.font), `chữ Outfit (${m.font})`);
  check(W, m.tabsRows === 1 && m.activeRadius === "999px", `tab con viên thuốc, 1 hàng (${m.tabsRows} hàng, bo ${m.activeRadius})`);
  check(W, /IBM Plex Mono/.test(m.numFont), `số trong bảng vẫn mono (${m.numFont})`);
  check(W, /^rgb\(/.test(m.headBg), `tiêu đề bảng nền đặc (${m.headBg})`);
  if (!m.narrow) {
    check(W, m.lastRight <= m.frameRight + 1 && m.scrollW <= 1, `bảng giá đủ cột, cột cuối không bị cắt (phải ${m.lastRight} ≤ ${m.frameRight}, cuộn ${m.scrollW}px)`);
    check(W, m.refColor === "rgb(250, 204, 21)", `màu bảng điện giữ nguyên: TC vàng (${m.refColor})`);
    check(W, m.order === "TC·Trần·Sàn", `OG1 thứ tự cột TC · Trần · Sàn (${m.order})`);
    check(W, m.hasGt && m.hasNn, `OG1 có Tổng GT + ĐTNN Mua / Bán`);
    check(W, m.bidRows > 0 && m.volColorOk, `OG1 KL bước giá cùng màu giá (${m.bidRows} dòng có sổ lệnh)`);
    check(W, m.hlTrack === 0, "OG1 bỏ chấm biên cao–thấp");
  }
  check(W, /nghìn đ/.test(m.units) && /cổ phiếu/.test(m.units) && /tỷ đ/.test(m.units), `OG1 ghi đơn vị (${m.units})`);
  check(W, m.overflow <= 0, `không tràn ngang (${m.overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang (${errs.length})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT tất cả.");
