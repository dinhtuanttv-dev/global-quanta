// "Mẫu Wyckoff" (05/12/2026, docs/wyckoff-pro/30) — Bộ lọc Hợp lưu (tab Kỹ thuật › 2. Bộ Lọc) + Smart Note, 2 khổ (1920, 390).
// Chạy: E2E_FAKE_SESSION=1 node scripts/e2e/wyckoff-pattern-filter.e2e.mjs <URL bản dựng> [thư mục ảnh] [--inject]
//   --inject: Gateway chưa deploy khối wyckoffPro → tự tính bằng bản đóng gói Gateway MỚI (backend/.../quantCore.mjs) trên lịch sử
//             Ngày công khai (elliott/history, 760 phiên) cho 12 dòng đầu, chèn vào phản hồi quét Hợp lưu. Không có cờ: dùng nguyên dữ liệu Gateway.
// Kiểm: thanh "Mẫu Wyckoff · thử nghiệm" + cột; lọc đổi số dòng mà KHÔNG đổi điểm/thứ tự; bảng chuyên sâu có khối + cảnh báo WY-r1;
//       Smart Note (khung Ngày) có khối Mẫu Wyckoff; 0 lỗi trang, 0 tràn ngang.
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4319";
const OUT = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : null;
const INJECT = process.argv.includes("--inject");
const GWHOST = "https://gateway-production-1da0.up.railway.app";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (w, ok, msg) => { console.log(`${ok ? "✔" : "✖"} [${w}] ${msg}`); if (!ok) fails.push(`[${w}] ${msg}`); };
const { wyckoffProScreen } = await import(pathToFileURL(path.resolve("backend/src/market/vendor/quantCore.mjs")).href);

let injected = null;
async function injectDoc(doc) {
  if (injected) return injected;
  for (const r of doc.results.slice(0, 12)) {
    const j = await (await fetch(`${GWHOST}/api/market/elliott/history?symbol=${r.ticker}&tf=D`)).json();
    const bars = (j.rows ?? []).slice(-760).map((x) => ({ date: x[0], open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
    r.wyckoffPro = bars.length >= 60 ? wyckoffProScreen(bars) : null;
  }
  for (const r of doc.results.slice(12)) r.wyckoffPro = null;
  injected = doc;
  return doc;
}

const browser = await chromium.launch();
for (const W of [1920, 390]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 768 ? 844 : 1080 } });
  if (process.env.E2E_FAKE_SESSION === "1") {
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
        if (INJECT && /\/api\/market\/strategies\/convergence/.test(req.url()) && r.ok()) {
          const doc = await injectDoc(await r.json());
          return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(doc) });
        }
        await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
      } catch { await route.abort().catch(() => {}); }
    });
  } else { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));

  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters&screener=convergence`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="convergence-row"]').first().waitFor({ timeout: 90_000 }).catch(() => {});
  const nRows = await p.locator('[data-testid="convergence-row"]').count();
  check(W, nRows > 0, `bảng Hợp lưu có dòng (${nRows})`);
  const bar = p.locator('[data-testid="wypro-filters"]');
  check(W, (await bar.count()) === 1 && /không tính điểm/.test(await bar.textContent()), "thanh lọc Mẫu Wyckoff có nhãn thử nghiệm, không tính điểm");
  if (W >= 768) check(W, (await p.locator('[data-testid="wypro-cell"]').count()) > 0, "cột Mẫu Wyckoff Pro hiển thị");
  const score = async () => p.locator('[data-testid="convergence-row"] span.font-mono.font-bold').allTextContents();
  const tick = async () => p.locator('[data-testid="convergence-row"] button[aria-label^="Phân tích chuyên sâu"]').allTextContents();
  const before = await tick(), sBefore = await score();
  await p.selectOption('[data-testid="wypro-phase"]', "B");
  const after = await tick(), sAfter = await score();
  check(W, after.length <= before.length && after.every((t) => before.includes(t)), `lọc Phase B: ${before.length} → ${after.length} dòng, chỉ bớt dòng`);
  const scoreOf = (ts, ss) => Object.fromEntries(ts.map((t, i) => [t, ss[i]]));
  const mb = scoreOf(before, sBefore), ma = scoreOf(after, sAfter);
  check(W, after.every((t) => ma[t] === mb[t]) && after.join() === before.filter((t) => after.includes(t)).join(), "điểm và thứ tự không đổi khi lọc");
  await p.selectOption('[data-testid="wypro-phase"]', "all");
  const first = p.locator('[data-testid="convergence-row"] button[aria-label^="Phân tích chuyên sâu"]').first();
  await first.click();
  const deep = p.locator('[data-testid="wypro-deep"]').first();
  await deep.waitFor({ timeout: 20_000 }).catch(() => {});
  check(W, (await deep.count()) > 0 && /WY-r1 KHÔNG ĐẠT/.test(await deep.textContent()), "bảng chuyên sâu có khối Mẫu Wyckoff + cảnh báo WY-r1");
  if (OUT) await p.screenshot({ path: path.join(OUT, `wyckoff-pattern-filter-${W}.png`) });

  // Smart Note (khung Ngày) — tab 1 Phân tích kỹ thuật.
  await p.goto(`${BASE}/?tab=phan-tich-ky-thuat`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.waitForTimeout(4000);
  // Điện thoại: Smart Note nằm trong bảng "Thêm".
  const more = p.locator('[data-testid="mobile-more"]');
  if (W < 768 && await more.count()) await more.first().click().catch(() => {});
  const snTab = p.getByRole("tab", { name: /Smart Note/ }).or(p.getByRole("button", { name: /^Smart Note$/ })).first();
  if (await snTab.count()) await snTab.click().catch(() => {});
  const snOpen = p.locator('[data-testid="smart-note-open"]').first();
  if (await snOpen.count()) await snOpen.click().catch(() => {});
  const snBlock = p.locator('[data-testid="smart-note"] [data-testid="wypro-deep"]').first();
  await snBlock.waitFor({ timeout: 30_000 }).catch(() => {});
  check(W, (await snBlock.count()) > 0 && /Mẫu Wyckoff/.test(await snBlock.textContent()), "Smart Note có khối Mẫu Wyckoff (khung Ngày)");
  if (OUT) await p.screenshot({ path: path.join(OUT, `wyckoff-pattern-smartnote-${W}.png`) });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(W, overflow <= 1, `không tràn ngang (${overflow}px)`);
  check(W, errs.length === 0, `không lỗi trang (${errs.slice(0, 2).join(" | ")})`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `KHÔNG ĐẠT: ${fails.length}` : "ĐẠT");
process.exit(fails.length ? 1 : 0);
