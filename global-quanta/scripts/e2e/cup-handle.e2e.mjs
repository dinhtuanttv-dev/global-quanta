// CAN SLIM cốc tay cầm v2 (CH4, 05/12/2026; + bậc Mở rộng CH-r2): Bộ lọc → phân tích chuyên sâu (mô phỏng 1–5 + KL + checklist) → "Mở biểu đồ TA"
// → Smart Note (sơ đồ sách, trạng thái, thanh cảnh báo) → "Vẽ lên chart". Trước khi Gateway có engine v2, kết quả CAN SLIM và
// Smart Note của các mã trong fixture được THAY bằng kết quả engine v2 tính trên máy từ nến thật (CUP_FIXTURE); mọi thứ khác lấy Gateway thật.
// Chạy: E2E_FAKE_SESSION=1 CUP_FIXTURE=<json> node scripts/e2e/cup-handle.e2e.mjs <URL bản dựng> [thư mục ảnh]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const FIX = process.env.CUP_FIXTURE ? JSON.parse(fs.readFileSync(process.env.CUP_FIXTURE, "utf8")) : null;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.addInitScript(() => {
  localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
});
await ctx.route(GW, async (route) => {
  const req = route.request(), url = req.url();
  const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (USER.test(url) || req.method() !== "GET") return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
  try {
    const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
    let body = null;
    if (FIX && /\/api\/market\/strategies\/camslim(\?|$)/.test(url) && r.ok()) {
      const doc = await r.json();
      body = JSON.stringify({ ...doc, engine: "screener-v2/S6+cup-handle-2.0.0", results: FIX.rows, resultCount: FIX.rows.length });
    }
    const m = url.match(/\/api\/market\/pattern-notes\/([A-Z0-9]+)(\?|$)/);
    if (FIX && m && FIX.notes[m[1]] && r.ok()) {
      const doc = await r.json(), note = FIX.notes[m[1]];
      const models = [note, ...(doc.models ?? []).filter((x) => x.source !== "camslim")];
      const hits = [{ source: "camslim", label: "CAMSLIM Cup & Handle", count: 1 }, ...(doc.hits ?? []).filter((h) => h.source !== "camslim")];
      body = JSON.stringify({ ...doc, models, hits });
    }
    await route.fulfill(body ? { status: 200, headers: { ...cors, "content-type": "application/json" }, body } : { response: r, headers: { ...r.headers(), ...cors } });
  } catch { await route.abort().catch(() => {}); }
});
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

// 1) Bộ lọc CAN SLIM: trạng thái v2 + chuẩn mẫu
await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters&screener=camslim`, { waitUntil: "domcontentloaded", timeout: 90_000 });
await p.locator('[aria-label="Phân tích chuyên sâu VHM"]').waitFor({ timeout: 90_000 });
const badges = await p.evaluate(() => [...document.querySelectorAll('[data-testid="cup-status"]')].map((e) => `${e.closest("tr")?.querySelector("button")?.textContent?.trim()}:${e.getAttribute("data-status")}`));
check(badges.includes("VHM:BREAKOUT") && badges.includes("HNM:FORMING"), `bảng có huy hiệu trạng thái v2 (${badges.join(", ")})`);
check(await p.getByText(/chuẩn mẫu \d+%/).first().isVisible(), "bảng hiện độ chuẩn mẫu");
// CH-r2: nhãn bậc mẫu hình
const tiers = await p.evaluate(() => [...document.querySelectorAll('[data-testid="cup-tier"]')].map((e) => `${e.closest("tr")?.querySelector("button")?.textContent?.trim()}:${e.getAttribute("data-tier")}`));
check(tiers.includes("VHM:oneil") && tiers.includes("BAF:extended"), `bảng có nhãn bậc Chuẩn O'Neil / Mở rộng (${tiers.join(", ")})`);

// 2) Phân tích chuyên sâu VHM: mô phỏng đúng sơ đồ
await p.locator('[aria-label="Phân tích chuyên sâu VHM"]').click();
const sk = p.locator('[data-testid="cup-sketch"]');
await sk.waitFor({ timeout: 60_000 });
const g = await sk.evaluate((el) => ({
  stages: [...el.querySelectorAll("[data-stage-badge]")].map((x) => x.getAttribute("data-stage-badge")).join(""),
  curve: el.querySelector('[data-testid="cup-curve"]')?.getAttribute("points")?.split(" ").length ?? 0,
  parts: ["cup-prior", "cup-depth", "cup-handle", "cup-breakout", "cup-today", "cup-vol-trend", "cup-offleft", "cup-book-schematic", "cup-checklist"].filter((t) => !el.querySelector(`[data-testid="${t}"]`)),
  std: el.querySelector('[data-testid="cup-std"]')?.textContent, checks: el.querySelectorAll("[data-check]").length,
  step: el.querySelector('[aria-current="step"]')?.getAttribute("data-step"),
}));
check(g.stages === "12345", `5 giai đoạn đánh số trên giá thật (${g.stages})`);
check(g.curve >= 10, `đường cốc chữ U (${g.curve} điểm)`);
check(g.parts.length === 0, `đủ lớp: đà tăng, độ sâu, tay cầm, mũi tên MUA, Hôm nay, xu hướng KL, % môi trái, sơ đồ sách, checklist${g.parts.length ? ` — thiếu ${g.parts}` : ""}`);
check(g.checks === 10 && /\d+%/.test(g.std ?? ""), `checklist 10 tiêu chí, chuẩn mẫu ${g.std}`);
check(g.step === "5", `sơ đồ sách tô giai đoạn 5 (${g.step})`);
if (OUT) await sk.screenshot({ path: path.join(OUT, "cup-sketch-VHM.png") });

// 3) Mở biểu đồ TA → Smart Note
await p.getByRole("button", { name: "Mở biểu đồ TA" }).first().click();
await p.waitForTimeout(4000);
await p.locator('[data-inspector-tab="notes"]').first().click().catch(() => {});
const card = p.locator('[data-note-source="camslim"]').first();
await card.waitFor({ timeout: 60_000 });
check(await card.locator('[data-testid="note-cup-header"]').isVisible(), "thẻ Smart Note có trạng thái v2 + chuẩn mẫu");
if (!(await card.locator('[data-testid="note-cup-alert-bar"]').isVisible().catch(() => false))) await card.locator("button[aria-expanded]").first().click();
await card.locator('[data-testid="note-cup-alert-bar"]').waitFor({ timeout: 20_000 });
const roles = await card.evaluate((el) => [...el.querySelectorAll("[data-alert-role]")].map((b) => `${b.getAttribute("data-alert-role")}:${b.disabled ? "off" : "on"}`).join(" "));
check(roles === "breakout:off pullback:on fail:on target1:on", `4 mốc cảnh báo O'Neil (${roles})`);
check(await card.locator('[data-testid="cup-book-schematic"]').isVisible(), "thẻ có sơ đồ sách 1–5");
const pts = await card.locator('[data-testid="note-points"]').textContent();
check(/Đáy trước đà tăng.*Môi trái.*Đáy cốc.*Môi phải.*Đáy tay cầm.*Phá vỡ/.test(pts ?? ""), "thẻ liệt kê 6 điểm mô hình");
if (OUT) await card.screenshot({ path: path.join(OUT, "cup-note-VHM.png") });
await card.locator('[data-testid="note-draw"]').click();
await p.waitForTimeout(2500);
check(await card.locator('[data-testid="note-draw"][aria-pressed="true"]').isVisible(), "bấm Vẽ lên chart → đang vẽ");
if (OUT) await p.screenshot({ path: path.join(OUT, "cup-chart-VHM.png"), fullPage: false });

// 4) Cốc đang hình thành (HNM): giai đoạn 1–3, pivot dự kiến, sơ đồ sách tô giai đoạn 3
await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters&screener=camslim`, { waitUntil: "domcontentloaded", timeout: 90_000 });
await p.locator('[aria-label="Phân tích chuyên sâu HNM"]').click({ timeout: 90_000 });
const sk2 = p.locator('[data-testid="cup-sketch"][data-status="FORMING"]');
await sk2.waitFor({ timeout: 60_000 });
const f = await sk2.evaluate((el) => ({
  stages: [...el.querySelectorAll("[data-stage-badge]")].map((x) => x.getAttribute("data-stage-badge")).join(""),
  step: el.querySelector('[aria-current="step"]')?.getAttribute("data-step"), handle: !!el.querySelector('[data-testid="cup-handle"]'),
  pivot: /Pivot dự kiến/.test(el.textContent ?? ""), line: el.querySelector('[data-testid="cup-status-line"]')?.textContent ?? "",
}));
check(f.stages === "123" && f.step === "3" && !f.handle && f.pivot, `cốc đang hình thành: giai đoạn ${f.stages}, sơ đồ tô ${f.step}, pivot dự kiến, chưa có tay cầm`);
check(/đã hồi \d+% chiều sâu/.test(f.line), `dòng trạng thái: ${f.line.slice(0, 70)}`);
if (OUT) await sk2.screenshot({ path: path.join(OUT, "cup-sketch-HNM.png") });

// 5) CH-r2: cốc bậc Mở rộng (BAF) — dòng trạng thái ghi bậc + % dưới giữa nền, không vào sổ
await p.goto(`${BASE}/?tab=phan-tich-ky-thuat&sub=filters&screener=camslim`, { waitUntil: "domcontentloaded", timeout: 90_000 });
await p.locator('[aria-label="Phân tích chuyên sâu BAF"]').click({ timeout: 90_000 });
const sk3 = p.locator('[data-testid="cup-sketch"]');
await sk3.waitFor({ timeout: 60_000 });
const tl = (await sk3.locator('[data-testid="cup-status-line"]').textContent()) ?? "";
check(/bậc Mở rộng/.test(tl) && /% phiên dưới giữa nền/.test(tl) && /không vào sổ/.test(tl), `bậc Mở rộng ghi rõ trong mô phỏng: ${tl.slice(0, 120)}`);
if (OUT) await sk3.screenshot({ path: path.join(OUT, "cup-sketch-BAF-extended.png") });

check(errs.length === 0, `0 lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} kiểm KHÔNG ĐẠT` : "\nTẤT CẢ ĐẠT");
process.exit(fails.length ? 1 : 0);
