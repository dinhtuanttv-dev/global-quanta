// AI Thần đèn — test chốt các quy tắc dữ liệu R1–R19 (docs/than-den/02_QUY_TAC_DU_LIEU.md).
// Fixture: cắt gọn từ dữ liệu prod 10/12/2026 (E4-HL v1.1) — các kỳ vọng dưới đây là điều ĐÃ QUAN SÁT được, không phải số bịa.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildWishes, rankCandidates, riskOf, thesisOf, WISH_RULES, ZERO_REASON_VI, DISCLAIMER_VI } from "../src/market/genie/wishRules.js";
import { computeMood, hueOf, turbulenceOf, densityOf, MOOD_RULES } from "../src/market/genie/moodRules.js";
import { answer, extractTicker, knownTickers, hasBanned, regimesDisagree, BANNED_VI, fold } from "../src/market/genie/askRouter.js";
import { sessionEntries, appendEntries, summarizeWishes, WISH_LEDGER, isPointInTime, retroEntries, forwardSchedule, sessionAfter, createWishLedger, WISH_FORWARD_FROM, WISH_RETRO_KEY } from "../src/market/genie/wishLedger.js";
import { createRateLimiter } from "../src/routes/genie.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const dec = () => clone(FX.decision);

// ---------- A. Điều ước ----------
test("R2/R3 prod 10/12: không mã mới, 7/10 mã ở vùng mua → 3 điều ước VPL, VPI, NAF theo hạng HL", () => {
  const b = buildWishes(dec());
  assert.equal(b.status, "OK");
  assert.deepEqual(b.wishes.map((w) => w.symbol), ["VPL", "VPI", "NAF"]);
  assert.deepEqual(b.baseline, ["VPL", "VPI", "NAF", "IDC", "VJC", "FRT", "VGS"]);
  assert.ok(b.wishes.every((w) => w.origin === "inZone"));
});

test("R3: mã EXTENDED / IN_BASE không bao giờ là điều ước (VCP cách mức dừng 64%)", () => {
  const b = buildWishes(dec());
  for (const t of ["VCP", "NT2", "AAS"]) assert.ok(!b.wishes.some((w) => w.symbol === t) && !b.baseline.includes(t), t);
});

test("R2: mã mới vào HL được ưu tiên trước mã đang giữ — nhưng chỉ khi đang ở vùng mua", () => {
  const d = dec(); d.hl.changes.added = ["VGS", "NT2"]; // VGS: BUY_ZONE, NT2: IN_BASE
  const b = buildWishes(d);
  assert.equal(b.wishes[0].symbol, "VGS"); assert.equal(b.wishes[0].origin, "added");
  assert.ok(!b.wishes.some((w) => w.symbol === "NT2"));
  d.hl.changes.added = []; d.hl.changes.backToZone = ["FRT"];
  assert.equal(buildWishes(d).wishes[0].origin, "backToZone");
});

test("R5: hợp đồng điều ước KHÔNG có confidence / pOutperform / Z (pOutperform prod chỉ 0,480–0,512)", () => {
  const p = FX.decision.portfolio.map((x) => x.pOutperform);
  assert.ok(Math.max(...p) - Math.min(...p) < 0.05, "quan sát: pOutperform không phân biệt được mã");
  const json = JSON.stringify(buildWishes(dec()));
  for (const k of ["confidence", "pOutperform", "\"Z\""]) assert.ok(!json.includes(k), k);
});

test("R4: pháp lý red / legalBlocked → loại; yellow → là rủi ro chính", () => {
  const d = dec();
  const b = buildWishes(d);
  assert.equal(b.wishes[0].symbol, "VPL"); assert.equal(b.wishes[0].riskKind, "legal");
  assert.match(b.wishes[0].keyRiskVi, /ký quỹ/);
  d.hl.upgrade.legalBlocked = ["VPL"];
  const b2 = buildWishes(d);
  assert.ok(!b2.wishes.some((w) => w.symbol === "VPL") && !b2.baseline.includes("VPL"));
  assert.deepEqual(b2.wishes.map((w) => w.symbol), ["VPI", "NAF", "IDC"]);
});

test("R6: mỗi thẻ ≥ 1 rủi ro; NAF không cảnh báo → rủi ro = mức dừng, không lặp dòng mức dừng", () => {
  const b = buildWishes(dec());
  for (const w of b.wishes) assert.ok(w.keyRiskVi && w.keyRiskVi.length > 5, w.symbol);
  const naf = b.wishes.find((w) => w.symbol === "NAF");
  assert.equal(naf.riskKind, "stop"); assert.match(naf.keyRiskVi, /Mức dừng 46\.863 \(cách giá 10,1%\)/); assert.equal(naf.stopVi, null);
  const vpi = b.wishes.find((w) => w.symbol === "VPI");
  assert.equal(vpi.riskKind, "warning"); assert.match(vpi.stopVi, /15,2%/);
  assert.equal(riskOf({ hl: {} }, null).keyRiskVi, "Rủi ro thị trường chung");
});

test("R7/R9: nhãn THĂM DÒ, miễn trừ cố định, tiền mặt = HL cash (mô tả), không câu khuyên tiền mặt", () => {
  const b = buildWishes(dec());
  assert.equal(b.label, "THĂM DÒ"); assert.equal(b.labelKind, "exploratory"); assert.equal(b.disclaimer, DISCLAIMER_VI);
  assert.ok(Math.abs(b.cash - 0.0482) < 1e-3);
  const kinds = new Set(b.wishes.flatMap((w) => w.sources.map((s) => s.kind)));
  assert.ok(!kinds.has("heuristic") && kinds.has("exploratory") && kinds.has("descriptive"));
  assert.ok(b.wishes[0].sources.some((s) => s.id === "zone" && s.kind === "descriptive"), "PZ-v2 gate:false → MÔ TẢ");
});

test("R1/R8: ngày 0 điều ước — đủ mã lý do, câu cố định", () => {
  assert.equal(buildWishes(null).status, "NO_DOC");
  let d = dec(); d.freshness.sessionsBehind = 2; assert.equal(buildWishes(d).status, "STALE"); assert.equal(buildWishes(d).wishes.length, 0);
  d = dec(); d.freshness.sessionsBehind = 1; const late = buildWishes(d); assert.equal(late.status, "LATE"); assert.equal(late.wishes.length, 3);
  d = dec(); d.hl.market.guard = true; assert.equal(buildWishes(d).status, "GUARD"); assert.equal(buildWishes(d).wishes.length, 0);
  d = dec(); for (const p of d.portfolio) p.hl.pz.state = "IN_BASE"; assert.equal(buildWishes(d).status, "NO_ZONE");
  d = dec(); d.hl.upgrade.legalBlocked = d.portfolio.map((p) => p.ticker); assert.equal(buildWishes(d).status, "ALL_BLOCKED");
  for (const k of Object.keys(ZERO_REASON_VI)) assert.ok(!hasBanned(ZERO_REASON_VI[k]), k);
});

test("R10: luận điểm dựng từ trường HL, đúng số prod", () => {
  const vpl = dec().portfolio.find((p) => p.ticker === "VPL");
  assert.equal(thesisOf(vpl), "Hạng HL 2, mạnh nhưng ngành đang ngược, sức mạnh dẫn dắt top 2,2%, 5 mô hình TA đạt; giá 103.100 trong vùng mua 97.970–106.050.");
  assert.equal(rankCandidates(dec()).inZone.length, 7);
  assert.equal(WISH_RULES.max, 3);
});

// ---------- B. Khói ----------
test("R12: hue theo độ rộng trong phiên — 0,3 đỏ cam, 0,5 vàng đồng, 0,7 xanh; prod 132/155 → 0,46", () => {
  assert.equal(hueOf(0.3), MOOD_RULES.hueRed); assert.equal(hueOf(0.5), MOOD_RULES.hueBrass); assert.equal(hueOf(0.7), MOOD_RULES.hueGreen);
  assert.equal(hueOf(0.1), MOOD_RULES.hueRed); assert.equal(hueOf(0.95), MOOD_RULES.hueGreen); assert.equal(hueOf(null), MOOD_RULES.hueBrass);
  const m = computeMood({ topbar: FX.topbar, vnCloses: [] });
  assert.equal(m.inputs.breadth.value, Math.round((132 / 287) * 1000) / 1000);
  assert.ok(m.hue > MOOD_RULES.hueRed && m.hue < MOOD_RULES.hueBrass);
});

test("R13: mật độ = GTGD đến 10:30 / TB 20 phiên cùng mốc, chặn 0,4–1,8; prod −19,5% → 0,805", () => {
  const d = densityOf(FX.topbar.liquidity);
  assert.equal(d.value, 0.805); assert.equal(d.cutoff, "10:30"); assert.equal(d.deviationPct, -19.5);
  assert.equal(densityOf({ data: { current: 100, mean: 10 } }).value, 1.8);
  assert.equal(densityOf({ data: { current: 1, mean: 10 } }).value, 0.4);
  assert.equal(densityOf({ data: { current: 1 } }).value, null);
});

test("R13b: độ xoáy = σ20 / trung vị σ20 250 phiên, chặn 0,5–2; thiếu lịch sử → null (khói dùng 1)", () => {
  let x = 1000; const calm = [], wild = [];
  for (let i = 0; i < 300; i++) { x *= 1 + (i % 2 ? 0.005 : -0.005); calm.push(x); }
  const t1 = turbulenceOf(calm); assert.ok(t1.value > 0.9 && t1.value < 1.1, String(t1.value));
  x = calm.at(-1); for (let i = 0; i < 20; i++) { x *= 1 + (i % 2 ? 0.04 : -0.04); wild.push(x); }
  assert.equal(turbulenceOf([...calm, ...wild]).value, 2);
  assert.equal(turbulenceOf(calm.slice(0, 100)).value, null);
  assert.equal(computeMood({ topbar: FX.topbar, vnCloses: calm.slice(0, 50) }).turbulence, 1);
});

test("R13c: ngoài giờ → chuyển động 50%; stale hoặc mất cả ba đầu vào → offline", () => {
  const m = computeMood({ topbar: FX.topbar, vnCloses: [] });
  assert.equal(m.inputs.breadth.status, "closed"); assert.equal(m.motion, 0.5); assert.equal(m.state, "closed"); assert.equal(m.label, "MÔ TẢ");
  const live = clone(FX.topbar); live.breadth.meta.status = "live";
  assert.equal(computeMood({ topbar: live, vnCloses: [] }).motion, 1);
  const stale = clone(FX.topbar); stale.breadth.meta.ageMs = 600_000; stale.breadth.meta.staleAfterMs = 300_000;
  stale.breadth.meta.status = "delayed";
  assert.equal(computeMood({ topbar: stale, vnCloses: [] }).state, "offline");
  const marked = clone(FX.topbar); marked.breadth.meta.status = "stale";
  assert.equal(computeMood({ topbar: marked, vnCloses: [] }).state, "offline");
  assert.equal(computeMood({ topbar: null, vnCloses: [] }).state, "offline");
});

test("R13c: ngoài giờ, số liệu cuối phiên đã cũ hơn staleAfterMs vẫn là closed, không xám (lỗi 24/12: tối nào cũng offline)", () => {
  const evening = clone(FX.topbar); evening.breadth.meta.status = "closed"; evening.breadth.meta.ageMs = 3 * 3600_000; evening.breadth.meta.staleAfterMs = 300_000;
  const m = computeMood({ topbar: evening, vnCloses: [] });
  assert.equal(m.state, "closed"); assert.equal(m.motion, 0.5);
});

// ---------- C. Sổ WISH-r1 ----------
const scored = (group, ticker, session, ex20, extra = {}) => ({ id: `${group}|${ticker}|${session}`, group, ticker, session, results: { 20: { excess: ex20, ...extra }, 5: { excess: ex20 / 2 } } });

test("R15: chỉ ghi phiên mới nhất; ghi W + B; không ghi đè bản cũ", () => {
  const b = buildWishes(dec());
  const e = sessionEntries(b, Date.parse("2026-12-10T12:00:00Z"));
  assert.equal(e.filter((x) => x.group === "W").length, 3); assert.equal(e.filter((x) => x.group === "B").length, 7);
  const late = buildWishes(Object.assign(dec(), { freshness: { sessionsBehind: 1 } }));
  assert.equal(sessionEntries(late).length, 0, "phiên chậm không vào sổ");
  const old = [{ ...e[0], results: { 20: { excess: 0.1 } } }];
  const next = appendEntries(old, e);
  assert.equal(next.length, 10); assert.deepEqual(next[0].results, { 20: { excess: 0.1 } });
});

test("R14: dưới 30 bản W đã chấm → CHƯA ĐỦ MẪU, không show; trừ phí 0,4%; loại sát trần", () => {
  const few = [scored("W", "AAA", "2026-01-01", 0.05), scored("W", "BBB", "2026-01-01", 0.01, { limitUp: true })];
  const s = summarizeWishes(few);
  assert.equal(s.show, false); assert.equal(s.verdict, "CHƯA ĐỦ MẪU"); assert.match(s.labelVi, /hiện 1\)/);
  assert.equal(s.horizons[20].meanExcessNet, 0.05 - WISH_LEDGER.cost);
});

test("WISH-r1: đủ 60 bản, W vượt cả VN-Index lẫn rổ cơ sở ở cả hai nửa → ĐẠT; W thua rổ → KHÔNG ĐẠT", () => {
  const mk = (wEx, bEx) => {
    const out = [];
    for (let i = 0; i < 20; i++) {
      const s = `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`;
      for (const t of ["AAA", "BBB", "CCC"]) out.push(scored("W", t, s, wEx + (i % 3) * 0.003));
      for (const t of ["DDD", "EEE"]) out.push(scored("B", t, s, bEx + (i % 2) * 0.002));
    }
    return out;
  };
  assert.equal(summarizeWishes(mk(0.03, 0.005)).verdict, "ĐẠT");
  assert.equal(summarizeWishes(mk(0.01, 0.04)).verdict, "KHÔNG ĐẠT");
});

// ---------- D. Hỏi đáp & lời thoại ----------
const ctx = () => { const d = dec(); return { decision: d, built: buildWishes(d), mood: computeMood({ topbar: FX.topbar, vnCloses: [] }), topbar: FX.topbar }; };

test("R18: mã phải có trong dữ liệu Elite; mã lạ → từ chối; chữ thường chỉ nhận ở câu ngắn", () => {
  const known = knownTickers(FX.decision);
  assert.deepEqual(extractTicker("VPL thế nào?", known), { ticker: "VPL", known: true });
  assert.deepEqual(extractTicker("vpl", known), { ticker: "VPL", known: true });
  assert.equal(extractTicker("hôm nay thị trường có gì mới không vậy bạn", known), null);
  const a = answer("XYZ có tốt không", ctx());
  assert.equal(a.intent, "TICKER_UNKNOWN"); assert.equal(a.focus, null);
});

test("R16: mã HL → trả lời từ tài liệu + nguồn + mở chi tiết mã", () => {
  const a = answer("VPL thế nào?", ctx());
  assert.equal(a.intent, "TICKER"); assert.deepEqual(a.focus, { tab: "tong-quan", ticker: "VPL" });
  assert.match(a.text, /hạng 2/); assert.match(a.text, /Vùng mua/); assert.equal(a.sources[0].asOf, "2026-12-10");
});

test("R11: câu về thị trường nêu nguồn chế độ; HL WEAK vs VIX NEUTRAL → nói rõ không cùng hướng", () => {
  assert.equal(regimesDisagree("WEAK", "NEUTRAL"), true); assert.equal(regimesDisagree("ACC", "NEUTRAL"), false); assert.equal(regimesDisagree(null, "NEUTRAL"), false);
  const a = answer("thị trường hôm nay", ctx());
  assert.equal(a.intent, "MARKET");
  assert.match(a.text, /132 mã tăng, 155 mã giảm/); assert.match(a.text, /30,9% mã trên MA20/); assert.match(a.text, /không cùng hướng/);
  assert.match(a.text, /cùng mốc 10:30/);
});

test("Ý định: điều ước, điều ước thứ tư, tiền mặt (R9), sổ (R14), dẫn đường tab", () => {
  const c = ctx();
  assert.equal(answer("điều ước hôm nay là gì", c).genieState, "granting");
  assert.match(answer("điều ước thứ tư", c).text, /chỉ có ba/);
  const cash = answer("nên giữ bao nhiêu tiền mặt", c);
  assert.equal(cash.intent, "CASH"); assert.match(cash.text, /không khuyên tỷ lệ tiền mặt/);
  const led = answer("đèn nhớ thế nào", { ...c, ledger: summarizeWishes([]) });
  assert.match(led.text, /chưa đủ 30/);
  assert.equal(answer("ngành nào đang dẫn", c).focus.tab, "phan-tich-nganh");
  assert.equal(answer("lãi suất thế nào", c).focus.tab, "phan-tich-vi-mo");
  assert.equal(answer("", c).intent, "EMPTY");
});

test("R17: không câu thoại nào chứa từ cấm; câu chứa từ cấm bị thay", () => {
  assert.ok(hasBanned("Mã này chắc chắn tăng")); assert.ok(hasBanned("NEN MUA ngay")); assert.ok(!hasBanned("Mức dừng 46.863"));
  const c = ctx();
  const qs = ["VPL", "VPI", "NAF", "thị trường", "điều ước", "điều ước thứ 4", "tiền mặt", "đèn nhớ", "ngành", "vĩ mô", "thế giới", "kỹ thuật", "giúp tôi", "abc xyz"];
  for (const q of qs) assert.ok(!hasBanned(answer(q, c).text), q);
  for (const w of buildWishes(dec()).wishes) assert.ok(!hasBanned(`${w.thesisVi} ${w.keyRiskVi}`), w.symbol);
  assert.ok(!hasBanned(DISCLAIMER_VI));
  assert.ok(BANNED_VI.length >= 8); assert.equal(fold("Đăng"), "dang");
});

test("Giới hạn hỏi 30 lượt/giờ/IP, tự dọn khoá", () => {
  let t = 0; const lim = createRateLimiter({ perHour: 2, maxKeys: 2, now: () => t });
  assert.equal(lim("a").ok, true); assert.equal(lim("a").ok, true); assert.equal(lim("a").ok, false);
  t += 3_600_001; assert.equal(lim("a").ok, true);
  lim("b"); lim("c"); lim("d");
});

// ---------- Dịch vụ + route ----------
import express from "express";
import { createGenieService } from "../src/market/genie/genieService.js";
import { createGenieRouter } from "../src/routes/genie.js";

test("Dịch vụ: cache theo phiên, ghi sổ một lần/phiên, khói cache 5 giây; route trả đúng + 429", async () => {
  let calls = 0, recorded = 0, t = 1_000_000;
  const svc = createGenieService({
    getDecision: () => ({ decision: async () => { calls++; return dec(); } }),
    getTopbar: async () => FX.topbar, getVnCloses: async () => [],
    ledger: { record: async () => { recorded++; }, score: async () => null, read: async () => ({ summary: summarizeWishes([]) }) },
    now: () => t, log: { warn() {} },
  });
  const w1 = await svc.wishes(), w2 = await svc.wishes();
  assert.equal(w1, w2); assert.equal(recorded, 1); assert.equal(calls, 2);
  const m1 = await svc.mood(); t += 1000; assert.equal(await svc.mood(), m1); t += 5000; assert.notEqual(await svc.mood(), m1);
  const app = express(); app.use(express.json());
  app.use("/api/genie", createGenieRouter({ getService: () => svc, limiter: createRateLimiter({ perHour: 1 }) }));
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/genie`;
    const wj = await (await fetch(`${base}/wishes`)).json();
    assert.deepEqual(wj.wishes.map((x) => x.symbol), ["VPL", "VPI", "NAF"]);
    const ask = (q) => fetch(`${base}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: q }) });
    const a = await ask("VPL"); assert.equal(a.status, 200); assert.equal((await a.json()).intent, "TICKER");
    const b = await ask("VPI"); assert.equal(b.status, 429); assert.ok(b.headers.get("retry-after"));
  } finally { server.close(); }
});

// ---------- WISH-r1h hồi cứu + lịch dự kiến ----------
const docAt = (date, builtAt, extra = {}) => ({ ...dec(), date, builtAt, freshness: undefined, ...extra });
const nxt = (d) => sessionAfter(d, 1);

test("R20: hồi cứu chỉ nhận tài liệu dựng trước giờ mở cửa phiên kế tiếp (prod 12/11 dựng 11:45 giờ VN ngày 13/11 → loại)", () => {
  assert.equal(isPointInTime(docAt("2026-11-12", "2026-11-13T04:45:00Z"), "2026-11-13"), false);
  assert.equal(isPointInTime(docAt("2026-11-13", "2026-11-14T11:54:00Z"), "2026-11-16"), true); // thứ Bảy, chưa có phiên mới
  assert.equal(isPointInTime(docAt("2026-12-01", "2026-12-01T10:01:00Z", { pzAddedAt: "2026-12-02T03:00:00Z" }), "2026-12-02"), false);
});

test("R20: hồi cứu không lấn sổ tiến (phiên ≥ 10/12 bị bỏ), id riêng, đánh dấu retro, ghi lý do từng phiên", () => {
  const docs = [docAt("2026-11-12", "2026-11-13T04:45:00Z"), docAt("2026-12-09", "2026-12-09T10:05:00Z"), docAt(WISH_FORWARD_FROM, "2026-12-10T10:10:00Z"), { date: "2026-11-05", builtAt: "2026-11-05T10:00:00Z" }];
  const { entries, sessions } = retroEntries(docs, { nextSessionOf: nxt });
  assert.deepEqual(sessions.map((s) => [s.date, s.status]), [["2026-11-05", "NO_HL"], ["2026-11-12", "LATE_BUILD"], ["2026-12-09", "OK"]]);
  assert.ok(entries.every((e) => e.retro && e.session === "2026-12-09" && e.id.startsWith("R")));
  assert.deepEqual(entries.filter((e) => e.group === "W").map((e) => e.ticker), ["VPL", "VPI", "NAF"]);
});

test("R21: sổ hồi cứu KHÔNG BAO GIỜ có phán quyết, kể cả khi ≥ 60 mẫu; chỉ hiện kỳ hạn đủ 30 mẫu", () => {
  const es = [];
  for (let i = 0; i < 70; i++) { const s = `2026-11-${String(10 + (i % 20)).padStart(2, "0")}`; es.push({ id: `RW|X${i}|${s}`, group: "W", ticker: `X${i}`, session: s, retro: true, results: { 5: { excess: 0.05 }, 20: { excess: 0.05 } } }); }
  const s = summarizeWishes(es, WISH_LEDGER, { retro: true });
  assert.equal(s.verdict, "HỒI CỨU"); assert.match(s.labelVi, /không dùng cho phán quyết/);
  assert.equal(s.horizons[5].show, true);
  const few = summarizeWishes(es.slice(0, 10), WISH_LEDGER, { retro: true });
  assert.equal(few.show, false); assert.equal(few.horizons[5].show, false);
});

test("R22: lịch dự kiến theo lịch phiên có nghỉ lễ; 3 điều ước/phiên từ 10/12 → 30 mẫu T+20 ngày 22/01/2027, 60 mẫu 12/02/2027", () => {
  const fwd = ["VPL", "VPI", "NAF"].map((t) => ({ group: "W", ticker: t, session: "2026-12-10" }));
  const sc = forwardSchedule(fwd);
  assert.equal(sc.perSession, 3);
  assert.deepEqual([sc.show.recordSessions, sc.show.lastRecordSession, sc.show.scoredOn], [10, "2026-12-23", "2027-01-22"]);
  assert.deepEqual([sc.verdict.recordSessions, sc.verdict.scoredOn], [20, "2027-02-12"]);
  assert.equal(forwardSchedule([{ group: "W", session: "2026-12-10", retro: true }]), null); // bản hồi cứu không tính vào sổ tiến
  assert.equal(sessionAfter("2026-12-10", 0), "2026-12-10");
});

test("R20: ensureRetro dựng một lần (không dựng lại khi đã có), sổ tiến giữ nguyên, read trả retro + schedule", async () => {
  const kv = new Map(), t = Date.parse("2026-12-10T15:00:00Z");
  const store = { getKv: async (k) => (kv.has(k) ? { value: kv.get(k) } : null), setKv: async (k, v) => { kv.set(k, v); } };
  const led = createWishLedger({ store, vnIndex: async () => [], now: () => t, log: { warn() {} }, adjustedCloses: async () => new Map() });
  let loads = 0;
  const load = async (d) => { loads++; return d === "2026-12-09" ? docAt(d, "2026-12-09T10:05:00Z") : null; };
  await led.ensureRetro(load);
  const first = loads; assert.ok(first >= 18);
  await led.ensureRetro(load); assert.equal(loads, first);
  assert.equal(kv.get(WISH_RETRO_KEY).entries.filter((e) => e.group === "W").length, 3);
  const r = await led.read();
  assert.equal(r.summary.total, 0); assert.equal(r.retro.summary.verdict, "HỒI CỨU"); assert.equal(r.forwardFrom, WISH_FORWARD_FROM);
  assert.equal(r.schedule, null);
});
