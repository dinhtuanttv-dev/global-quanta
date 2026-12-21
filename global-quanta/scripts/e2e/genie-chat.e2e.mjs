// AI Thần đèn hội thoại A3 (docs/than-den/07). Hai chế độ:
//   GENIE_V2=1: /api/market/features báo genieChatV2:true; /api/genie/ask trả lời bằng CHÍNH mã Gateway (createGenieService, công tắc bật)
//              chạy trên fixture prod 10/12/2026 — vì Gateway prod chưa bật cờ nên không có thẻ.
//   GENIE_V2=0: cùng mã Gateway với công tắc TẮT (trả lời như main) → sân khấu phải y như main (tự dẫn đường, không có hội thoại).
//   /ask và /features trả cục bộ: không phụ thuộc giới hạn 30 lượt/giờ hay mạng tới Gateway thật.
//   E2E_REAL=1: không giả gì — kiểm bản prod với Gateway thật (cần Gateway đã bật đúng GENIE_V2; tốn 4 lượt /ask mỗi lần chạy).
//   GENIE_VOICE=1 (A4): công tắc micro bật; bộ nhận dạng giọng nói giả trong trình duyệt nói "ép pê tê thế nào" → kiểm lời báo, bản nháp, KHÔNG tự gửi.
//              GENIE_V2=0 + GENIE_VOICE=1: micro phải ẩn (cần cả hai công tắc).
//   A5 (khi GENIE_V2=1): ghim VPL + VPI -> bảng so; gợi ý hỏi tiếp chỉ điền ô hỏi; cảnh báo giá trên thẻ ghi vào kho cảnh báo GIẢ trong bộ nhớ
//   (/api/market/elliott/alerts không bao giờ chạm kho thật, kể cả E2E_REAL).
// Chạy: E2E_FAKE_SESSION=1 GENIE_V2=1|0 [GENIE_VOICE=1] node scripts/e2e/genie-chat.e2e.mjs <URL bản dựng> [thư mục ảnh]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("backend/package.json"));
const { chromium } = require("playwright");
const { createGenieService } = await import(pathToFileURL(path.resolve("backend/src/market/genie/genieService.js")).href);

const BASE = process.argv[2] || "http://localhost:4331";
const OUT = process.argv[3] || null;
const V2 = process.env.GENIE_V2 === "1";
const REAL = process.env.E2E_REAL === "1";
const VOICE = process.env.GENIE_VOICE === "1";
const GW = /gateway-production-1da0\.up\.railway\.app/;
const USER = /\/api\/(auth\/|market\/(watchlists|chart-state|elliott\/counts|elliott\/alerts|radar(?!\/signals)|workspace|screener-prefs|notes|alerts))/;
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "✔" : "✖"} ${msg}`); if (!ok) fails.push(msg); };
if (process.env.E2E_FAKE_SESSION !== "1") { console.error("Cần E2E_FAKE_SESSION=1."); process.exit(2); }

const FX = JSON.parse(fs.readFileSync(path.resolve("backend/test/fixtures/genie-prod-2026-12-10.json"), "utf8"));
const svc = createGenieService({ getDecision: () => ({ decision: async () => JSON.parse(JSON.stringify(FX.decision)) }), getTopbar: async () => FX.topbar, getVnCloses: async () => [],
  features: () => ({ genieChatV2: V2 }), log: { warn() {} } });

const browser = await chromium.launch();
async function run(viewport, tag) {
  const ctx = await browser.newContext({ viewport });
  const alertStore = { alerts: [], events: [], unread: 0, disclaimer: "", maxAlerts: 50 }, alertPuts = [];
  await ctx.addInitScript(() => {
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "e2e", refresh_token: "e2e", expires_at: Date.now() + 3_600_000, user: { id: "e2e", email: "e2e@local", admin: false, mustChangePassword: false } }));
    localStorage.setItem("gq:genie:prefs", JSON.stringify({ muted: true, still: true, sound: false }));
  });
  if (VOICE) await ctx.addInitScript(() => {
    // Bộ nhận dạng giả: không đụng micro thật; đếm số lần bắt đầu để kiểm "chỉ ghi khi bấm".
    window.__micStarts = 0;
    // Chromium mới có sẵn SpeechRecognition (không tiền tố) -> đè cả hai tên.
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
      start() { window.__micStarts++; this.lang && setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "ép pê tê thế nào" }], { isFinal: true })] }); this.onend?.(); }, 300); }
      stop() { this.onend?.(); } abort() {}
    };
  });
  await ctx.route(GW, async (route) => {
    const req = route.request(), url = req.url();
    const cors = { "access-control-allow-origin": req.headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
    const json = (body) => route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    // Công tắc cố định (không phụ thuộc mạng tới Gateway thật — SWR không thử lại khi lỗi).
    if (!REAL && /\/api\/market\/features(\?|$)/.test(url)) return json({ cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: V2, genieVoice: VOICE });
    if (/\/api\/market\/elliott\/alerts(\?|$)/.test(url)) {
      if (req.method() === "PUT") { alertPuts.push(JSON.parse(req.postData() ?? "{}")); alertStore.alerts = alertPuts.at(-1).alerts ?? []; }
      return json(alertStore);
    }
    if (!REAL && /\/api\/genie\/ask$/.test(url) && req.method() === "POST") return json(await svc.ask(JSON.parse(req.postData() ?? "{}").question ?? ""));
    if (USER.test(url) || (req.method() !== "GET" && !/\/api\/genie\/ask$/.test(url))) return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
    try {
      const r = await route.fetch({ headers: { ...req.headers(), origin: "https://dinhtuan-ck.vercel.app" } });
      await route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    } catch { await route.abort().catch(() => {}); }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/?tab=tong-quan`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await p.locator('[data-testid="genie-lamp"]').waitFor({ timeout: 90_000 });
  await p.waitForTimeout(1500);
  await p.locator('[data-testid="genie-lamp"]').click();
  const stage = p.locator('[data-testid="genie-stage"]');
  await stage.waitFor({ timeout: 30_000 });
  await p.waitForTimeout(2500);
  const ask = async (text) => { await p.locator('[data-testid="genie-input"]').fill(text); await p.locator('[data-testid="genie-input"]').press("Enter"); };

  if (V2) {
    // Công tắc đến từ /api/market/features (SWR): sân khấu mở trước khi có kết quả thì chuyển sang hội thoại ngay sau đó.
    await p.locator('.genie-stage[data-chat="v2"]').waitFor({ timeout: 15_000 }).catch(() => {});
    check((await p.locator(".genie-stage").getAttribute("data-chat")) === "v2", `${tag}: sân khấu ở chế độ hội thoại`);
    const mic = p.locator('[data-testid="genie-mic"]');
    if (VOICE) {
      await mic.waitFor({ timeout: 10_000 }).catch(() => {});
      check(await mic.isVisible() && (await p.evaluate(() => window.__micStarts)) === 0, `${tag}: micro có nút, chưa ghi khi chưa bấm`);
      await mic.click();
      const note = p.locator('[data-testid="genie-mic-consent"]');
      check(await note.isVisible() && /Google/.test((await note.textContent()) ?? "") && (await p.evaluate(() => window.__micStarts)) === 0, `${tag}: lần đầu hiện lời báo nơi âm thanh đi tới, chưa ghi`);
      await p.locator('[data-testid="genie-mic-agree"]').click();
      await p.waitForTimeout(1500);
      const draft = await p.locator('[data-testid="genie-input"]').inputValue();
      check(draft === "FPT thế nào", `${tag}: chữ nghe được thành bản nháp đã gộp mã (${draft})`);
      check(/FPT/.test((await p.locator('[data-testid="genie-mic-heard"]').textContent()) ?? ""), `${tag}: hiện mã nghe được để xác nhận`);
      check((await p.locator('[data-testid="genie-turn"]').count()) === 0, `${tag}: không tự gửi câu hỏi từ micro`);
      if (OUT) await p.screenshot({ path: path.join(OUT, `genie-voice-${tag}.png`) });
      await p.locator('[data-testid="genie-input"]').fill("");
    } else check((await mic.count()) === 0, `${tag}: công tắc micro tắt: không có nút micro`);
    await ask("VPL thế nào?");
    const card = p.locator('[data-testid="genie-card-VPL"]');
    await card.waitFor({ timeout: 20_000 }).catch(() => {});
    check(await card.isVisible(), `${tag}: thẻ VPL hiện trong hội thoại`);
    const t = (await card.textContent()) ?? "";
    check((REAL ? /\d{1,3}(\.\d{3})+ đ/ : /103\.100 đ/).test(t) && /THĂM DÒ/.test(t) && /MÔ TẢ/.test(t) && /QUY TẮC KINH NGHIỆM/.test(t), `${tag}: giá + nhãn bằng chữ (${t.replace(/\s+/g, " ").slice(0, 140)})`);
    check(/Giá đóng cửa phiên \d{2}\/\d{2}/.test(t) && /Rủi ro chính/.test(t), `${tag}: độ mới + rủi ro chính trên thẻ`);
    check((await p.locator('[data-testid="genie-turn-tier"]').first().textContent())?.startsWith("Cách trả lời:") === true, `${tag}: cách trả lời ghi bằng chữ`);
    check((await p.locator(".genie-stage").getAttribute("data-tier")) === null, `${tag}: không có vòng sáng bậc riêng (data-tier trống)`);
    await p.waitForTimeout(4000);
    check(await stage.isVisible(), `${tag}: không tự chuyển tab sau khi trả lời (sân khấu vẫn mở sau 4 giây)`);
    await ask("Thị trường hôm nay?");
    await p.locator('[data-testid="genie-card-market"]').waitFor({ timeout: 20_000 }).catch(() => {});
    check(await p.locator('[data-testid="genie-card-market"]').isVisible(), `${tag}: thẻ thị trường hiện`);
    check((await p.locator('[data-testid="genie-turn"]').count()) === 2, `${tag}: giữ lịch sử 2 lượt`);
    // A5: gợi ý hỏi tiếp — bấm chỉ điền ô hỏi, không tự gửi.
    const fu = p.locator('[data-testid="genie-follow-up"]');
    check((await fu.count()) >= 2 && (await fu.count()) <= 3, `${tag}: có 2–3 gợi ý hỏi tiếp (${await fu.count()})`);
    const fuText = ((await fu.first().textContent()) ?? "").trim();
    await fu.first().click();
    await p.waitForTimeout(800);
    check((await p.locator('[data-testid="genie-input"]').inputValue()) === fuText && (await p.locator('[data-testid="genie-turn"]').count()) === 2, `${tag}: gợi ý chỉ điền ô hỏi (${fuText}), không tự gửi`);
    // A5: ghim VPL + VPI cùng phiên -> bảng so cùng trường.
    await ask("VPI thế nào?");
    await p.locator('[data-testid="genie-card-VPI"]').waitFor({ timeout: 20_000 }).catch(() => {});
    await p.locator('[data-testid="genie-pin-VPL"]').click();
    await p.locator('[data-testid="genie-pin-VPI"]').click();
    const cmp = p.locator('[data-testid="genie-compare"]');
    const cmpText = (await cmp.textContent().catch(() => "")) ?? "";
    check((await cmp.getAttribute("data-state").catch(() => null)) === "ok" && /Không xếp hạng/.test(cmpText) && /THĂM DÒ/.test(cmpText), `${tag}: ghim 2 thẻ -> bảng so cùng trường, không xếp hạng`);
    if (OUT) { await cmp.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, `genie-compare-${tag}.png`) }); }
    // A5: cảnh báo giá trên thẻ VPI: gõ mức -> xem trước -> xác nhận.
    await p.locator('[data-testid="genie-alert-VPI"]').click();
    const vpiClose = Number((((await p.locator('[data-testid="genie-card-VPI"] .gn-card-close').textContent()) ?? "").replace(/\D/g, "")));
    const level = Math.round(vpiClose * 1.1 / 100) * 100;
    await p.locator('[data-testid="genie-alert-price-VPI"]').fill(level.toLocaleString("vi-VN"));
    await p.locator('[data-testid="genie-alert-next-VPI"]').click();
    const prev = (await p.locator('[data-testid="genie-alert-preview-VPI"]').textContent().catch(() => "")) ?? "";
    check(/đóng cửa ≥/.test(prev) && alertPuts.length === 0, `${tag}: xem trước cảnh báo, chưa lưu (${prev.slice(0, 70)})`);
    if (OUT) { await p.locator('[data-testid="genie-alert-preview-VPI"]').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, `genie-alert-${tag}.png`) }); }
    await p.locator('[data-testid="genie-alert-confirm-VPI"]').click();
    await p.locator('[data-testid="genie-alert-done-VPI"]').waitFor({ timeout: 10_000 }).catch(() => {});
    const put = alertPuts.at(-1)?.alerts?.at(-1);
    check(alertPuts.length === 1 && put?.symbol === "VPI" && put?.condition?.close === true && put?.condition?.price === level && /Đã đặt/.test((await p.locator('[data-testid="genie-alert-done-VPI"]').textContent()) ?? ""),
      `${tag}: xác nhận -> lưu đúng 1 cảnh báo theo giá đóng cửa (${put?.label ?? "-"})`);
    const sceneH = (await p.locator(".genie-scene").boundingBox())?.height ?? 0;
    check(sceneH > 0 && sceneH <= (tag === "mobile" ? 130 : 180), `${tag}: cảnh thu nhỏ sau câu hỏi (${Math.round(sceneH)} px)`);
    if (OUT) {
      await p.locator('[data-testid="genie-card-VPL"]').scrollIntoViewIfNeeded().catch(() => {});
      await p.screenshot({ path: path.join(OUT, `genie-chat-v2-${tag}.png`) });
    }
    await p.locator('[data-testid="genie-turn-open"]').first().scrollIntoViewIfNeeded().catch(() => {});
    await p.locator('[data-testid="genie-turn-open"]').first().click();
    await stage.waitFor({ state: "detached", timeout: 15_000 }).catch(() => {});
    check((await stage.count()) === 0, `${tag}: bấm "Mở phân tích" mới dẫn đường và đóng sân khấu`);
  } else {
    check((await p.locator(".genie-stage").getAttribute("data-chat")) === null, `${tag}: công tắc tắt: không có chế độ hội thoại`);
    check((await p.locator('[data-testid="genie-mic"]').count()) === 0, `${tag}: công tắc tắt: không có nút micro${VOICE ? " (dù genieVoice bật)" : ""}`);
    await ask("VPL thế nào?");
    await p.waitForTimeout(1500);
    check((await p.locator('[data-testid="genie-thread"]').count()) === 0, `${tag}: công tắc tắt: không có danh sách lượt hỏi`);
    check(((await p.locator('[data-testid="genie-subtitle"]').textContent()) ?? "").includes("VPL"), `${tag}: công tắc tắt: trả lời ở phụ đề như main`);
    await stage.waitFor({ state: "detached", timeout: 20_000 }).catch(() => {});
    check((await stage.count()) === 0, `${tag}: công tắc tắt: tự dẫn đường rồi đóng như main`);
  }
  check(errs.length === 0, `${tag}: không lỗi trang${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
  await ctx.close();
}
await run({ width: 1440, height: 900 }, "desktop");
await run({ width: 390, height: 844 }, "mobile");
await browser.close();
console.log(fails.length ? `\n${fails.length} lỗi` : "\nĐẠT");
process.exit(fails.length ? 1 : 0);
