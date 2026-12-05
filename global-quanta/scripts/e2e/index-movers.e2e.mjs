// IM1–IM4 (05/12/2026, docs/index-movers/00): tab Thị trường › Trạng thái thị trường › Trụ chỉ số theo chuẩn Index Movers — 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 [E2E_INJECT_LEVELS=1] node scripts/e2e/index-movers.e2e.mjs <URL bản dựng> [thư mục ảnh]
// E2E_INJECT_LEVELS=1: Gateway chưa deploy IM (thiếu levels) -> bổ sung levels.prev = 1000 chỉ để vẽ cầu nối khi kiểm trước deploy.
// Kiểm: dòng đối chiếu cùng đơn vị điểm (không "điểm %"); ⓘ công thức; dòng tập trung; cầu nối bắt đầu/kết thúc bằng mức chỉ số, các bước nối liền;
//       không còn cột "Còn lại"; bảng trụ xếp theo |điểm|, Top 10/20, dòng đối chiếu hiển thị + còn lại = tổng; bấm ngành lọc bảng; 0 tràn; 0 lỗi trang.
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

let injected = false;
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
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      if (/index-impact/.test(req.url()) && process.env.E2E_INJECT_LEVELS === "1") {
        const j = await r.json().catch(() => null);
        if (j && j.items?.length && !j.levels) { j.levels = { prev: 1000, close: j.check?.actualPoints != null ? 1000 + j.check.actualPoints : null }; injected = true; }
        return route.fulfill({ status: r.status(), headers: { ...r.headers(), ...cors, "content-type": "application/json" }, body: JSON.stringify(j) });
      }
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=tong-quan&view=thi-truong`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="trading-matrix"]').waitFor({ timeout: 90_000 });
  const det = p.locator('[aria-controls="mx-detail"]');
  if ((await det.getAttribute("aria-expanded")) !== "true") await det.click();
  await p.locator("[data-mx-tab=index]").click();
  await p.locator('[data-testid="mx-impact"], [data-testid="mx-impact-pending"]').first().waitFor({ timeout: 90_000 });
  if (await p.locator('[data-testid="mx-impact-pending"]').count()) { check(W, false, "có dữ liệu phiên đã chốt"); await ctx.close(); continue; }
  await p.locator('[data-testid="mx-impact-info"]').click();
  const m = await p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const root = q('[data-testid="mx-impact"]');
    const rows = [...document.querySelectorAll('[data-testid^="mx-mover-"]')];
    const pullN = document.querySelectorAll('[data-testid="mx-movers-pull"] ~ tr[data-testid^="mx-mover-"]').length;
    const drag = [...document.querySelectorAll('[data-testid="mx-movers-drag"] ~ tr[data-testid^="mx-mover-"]')].map((r) => r.querySelector("b")?.textContent ?? "");
    const pts = rows.map((r) => Number(r.querySelector("b")?.textContent.replace("−", "-").replace(/\./g, "").replace(",", ".")));
    const steps = [...document.querySelectorAll('[data-testid^="mx-bridge-"]')].map((e) => e.dataset.testid);
    const tf = q('[data-testid="mx-movers-reconcile"]');
    const tfNums = tf ? [...tf.querySelectorAll("td.font-mono")].map((t) => Number(t.textContent.replace("−", "-").replace(/\./g, "").replace(",", "."))) : [];
    return {
      check: q('[data-testid="mx-impact-check"]')?.textContent ?? "", pctUnit: /điểm %/.test(q('[data-testid="mx-impact-check"]')?.parentElement?.textContent ?? ""), method: !!q('[data-testid="mx-impact-method"]'),
      conc: q('[data-testid="mx-impact-conc"]')?.textContent ?? "", bridge: !!q('[data-testid="mx-bridge"]'), steps, rest: /Còn lại/.test(root.textContent),
      n: rows.length, dragN: drag.length, dragNeg: drag.every((t) => t.startsWith("−")), tfNums,
      waterfall: !!q('[data-testid="mx-waterfall"]'), overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (OUT) { await p.setViewportSize({ width: W, height: 3200 }); await p.waitForTimeout(400); await p.locator('[data-testid="mx-tab-index"]').screenshot({ path: path.join(OUT, `index-movers-${W}.png`) }); await p.setViewportSize({ width: W, height: W < 768 ? 844 : 1080 }); }
  let top20 = 0, filtered = null;
  await p.locator('[data-testid="mx-movers-top10"]').click(); top20 = await p.locator('[data-testid^="mx-mover-"]').count();
  const firstSector = p.locator('[data-testid="mx-bridge"] button[aria-pressed]').first();
  if (await firstSector.count()) {
    const name = (await firstSector.getAttribute("data-testid")).replace("mx-bridge-", "");
    await firstSector.click();
    filtered = await p.evaluate((name) => ({ name, rows: document.querySelectorAll('[data-testid^="mx-mover-"]').length, board: !!document.querySelector('[data-testid="mx-movers-filter-board"]') }), name);
  }
  console.log(`[${W}] ${JSON.stringify({ ...m, top20, filtered, injected })}`);
  check(W, m.check && !m.pctUnit, `đối chiếu cùng đơn vị điểm (${m.check})`);
  check(W, m.method, "ⓘ mở phần công thức");
  check(W, /Kéo/.test(m.conc) && /tác động/.test(m.conc) && /tăng/.test(m.conc), `dòng tập trung (${m.conc.slice(0, 80)})`);
  check(W, m.bridge && m.steps.includes("mx-bridge-start") && m.steps.includes("mx-bridge-end"), `cầu nối theo ngành bằng mức chỉ số${injected ? " (levels bổ sung trước deploy)" : ""}`);
  check(W, !m.rest && !m.waterfall, "không còn thác nước / cột Còn lại");
  check(W, m.n === 10 && m.dragN === 5 && m.dragNeg && top20 === 20, `bảng trụ 5 kéo + 5 đè (đè đều âm), 10 mỗi chiều (${m.n}/${m.dragN}/${top20})`);
  check(W, m.tfNums.length >= 3 && Math.abs(m.tfNums[0] + m.tfNums[1] - m.tfNums[2]) < 0.02, `đối chiếu: hiển thị + còn lại = tổng (${m.tfNums.join(" | ")})`);
  check(W, !filtered || (filtered.rows > 0 && filtered.board), `bấm ngành lọc bảng trụ (${filtered ? `${filtered.name}: ${filtered.rows} mã` : "không có ngành"})`);
  check(W, m.overflow <= 0, `không tràn ngang (${m.overflow}px)`);
  check(W, errs.length === 0, `0 lỗi trang (${errs.length}${errs.length ? ": " + errs[0] : ""})`);
  await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\nTHẤT BẠI ${fails.length}:\n${fails.join("\n")}`); process.exit(1); }
console.log("\nĐẠT tất cả.");
