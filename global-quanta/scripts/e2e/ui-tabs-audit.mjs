// UI-SYNC (08/12/2026, docs/ui-sync/00): đo hiện trạng giao diện 7 tab chính (chỉ đọc) — so với chuẩn kính của Tổng quan / Kỹ thuật.
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/ui-tabs-audit.mjs <URL> <thư mục ảnh> [json ra]
// Đo trên tab mặc định của mỗi trang: có .q-glass; số nút chữ < 11px; họ phông; số màu chữ / nền khác nhau; bán kính bo thẻ;
// kiểu tab con (.q-subtabs hay khác); số thẻ kính .ta-card; tràn ngang; lỗi trang. Dữ liệu thật qua Gateway (chỉ GET), phiên giả.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:4319", OUT = process.argv[3], JOUT = process.argv[4];
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const TABS = ["tong-quan", "phan-tich-ky-thuat", "ket-noi-the-gioi", "phan-tich-nganh", "phan-tich-vi-mo", "phan-tich-co-ban", "quyet-dinh"];
const res = {};
const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  await ctx.addInitScript(() => localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } })));
  await ctx.route(GW, async (route) => {
    const req = route.request();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (USER.test(req.url()) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try { const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } }); await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } }); }
    catch { await route.abort().catch(() => {}); }
  });
  for (const tab of TABS) {
    const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${BASE}/?tab=${tab}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await p.locator("#main-tab-panel").waitFor({ timeout: 90_000 });
    await p.waitForTimeout(14000);
    const m = await p.evaluate(() => {
      const panel = document.querySelector("#main-tab-panel");
      const root = panel.firstElementChild;
      const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
      const texts = [...panel.querySelectorAll("*")].filter((e) => !e.closest("svg") && !e.closest("canvas") && vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
      const fs = texts.map((e) => parseFloat(getComputedStyle(e).fontSize));
      const fam = {}; for (const e of texts) { const f = getComputedStyle(e).fontFamily.split(",")[0].replace(/"/g, "").trim(); fam[f] = (fam[f] || 0) + 1; }
      const colors = new Set(texts.map((e) => getComputedStyle(e).color));
      const blocks = [...panel.querySelectorAll("section, article, [class*='card'], [class*='rounded-']")].filter(vis);
      const bgs = new Set(blocks.map((e) => getComputedStyle(e).backgroundColor).filter((c) => c !== "rgba(0, 0, 0, 0)"));
      const radii = {}; for (const e of blocks) { const r = getComputedStyle(e).borderTopLeftRadius; if (r !== "0px") radii[r] = (radii[r] || 0) + 1; }
      const tablists = [...panel.querySelectorAll('[role="tablist"]')].filter(vis);
      return {
        glass: !!panel.querySelector(".q-glass"), rootCls: (root?.className || "").toString().slice(0, 80),
        texts: texts.length, small: fs.filter((f) => f < 11).length, tiny: fs.filter((f) => f < 10).length,
        fonts: Object.entries(fam).sort((a, b) => b[1] - a[1]).slice(0, 4), textColors: colors.size, blockBgs: bgs.size,
        radii: Object.entries(radii).sort((a, b) => b[1] - a[1]).slice(0, 5), taCards: panel.querySelectorAll(".ta-card").length,
        tablists: tablists.length, qSubtabs: panel.querySelectorAll(".q-subtabs").length,
        tabLabels: tablists.slice(0, 2).map((t) => [...t.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim().slice(0, 18)).join(" / ")),
        overflow: document.documentElement.scrollWidth - window.innerWidth, height: Math.round(panel.scrollHeight),
      };
    });
    m.errors = errs.length;
    res[`${tab}@${W}`] = m;
    console.log(W, tab, JSON.stringify(m));
    if (OUT) await p.screenshot({ path: `${OUT}/${tab}-${W}.png`, fullPage: false });
    await p.close();
  }
  await ctx.close();
}
await browser.close();
if (JOUT) fs.writeFileSync(JOUT, JSON.stringify(res, null, 1));
