// Bộ não AI Thần đèn B3 (docs/than-den/04, R37–R42): Thủ thư (BM25 trên ghi chú) + Điều phối (bậc A → B) trong /api/genie/ask.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BRAIN_ROOT, EVIDENCE } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { paths, fullPath } from "../src/market/brain/notes.js";
import { createScribe } from "../src/market/brain/scribe.js";
import { createLibrarian, tokenize, bigrams, datesIn, plainLines, passagesOf } from "../src/market/brain/librarian.js";
import { orchestrate, composeB, rosterOf, clip, OVERRIDE_B, NO_NOTE_TOPICS } from "../src/market/brain/orchestrator.js";
import { createGenieService } from "../src/market/genie/genieService.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const dec = (extra = {}) => ({ ...clone(FX.decision), freshness: undefined, ...extra });
const quiet = { warn() {}, info() {} };

const SNAPSHOT = {
  scannedAt: "2026-12-10T20:00:00Z", marketData: { dataAsOf: "2026-12-10" },
  sectors: [{ sector: "Ngan hang", netScore: 28.76, tickerCount: 29 }],
  upcomingEvents: [{ executionDate: "2026-12-29", title: "GSO cong bo CPI", direction: "positive", category: "macro" }],
  upMovers: [], downMovers: [{ ticker: "VPL", label: "tin bat loi thu nghiem" }],
  tickerImpacts: { VPL: { direction: "harm", compositeScore: 8 } },
};

/** Kho dựng bằng chính tác nhân Ghi chép từ tài liệu Elite thật (09–10/12) + một lượt quét xúc tác. */
async function buildVault() {
  const docs = { "2026-12-09": dec({ date: "2026-12-09", builtAt: "2026-12-09T10:00:00Z" }), "2026-12-10": dec({ date: "2026-12-10", builtAt: "2026-12-10T10:00:00Z" }) };
  const latest = { ...docs["2026-12-10"], ledgerSummary: { horizons: { 5: { n: 7, meanExcess: 0.0189, hitRate: 0.857, meanPortfolioNet: 0.0126 } } } };
  const vault = createVault();
  const scribe = createScribe({ vault, getDecision: () => ({ decision: async (d) => (d ? docs[d] ?? null : latest) }), getTopbar: async () => FX.topbar,
    getCatalysts: async () => SNAPSHOT, getWishLedger: async () => null, log: quiet, rules: { backfillFrom: "2026-12-09", maxBackfill: 10 } });
  const r = await scribe.run();
  assert.equal(r.ok, true);
  return vault;
}
const heldOf = (d) => new Set((d.portfolio ?? []).filter((p) => p.hl).map((p) => p.ticker));
const A = (intent, text = "Câu trả lời bậc A.", focus = null) => ({ version: "genie-ask-1", intent, text, focus, sources: [{ id: "elite", labelVi: "Elite", asOf: "2026-12-10" }], genieState: "speaking" });

test("Thủ thư: tách từ không dấu, giữ ngày ISO, cặp từ, ngày dd/mm theo năm của hôm nay", () => {
  assert.deepEqual(tokenize("Ngành Bất động sản 2026-12-10"), ["nganh", "bat", "dong", "san", "2026-12-10"]);
  assert.deepEqual(bigrams(["lai", "suat", "fed"]), ["lai_suat", "suat_fed"]);
  assert.deepEqual(datesIn("phiên 09/12 và 10/12", "2026-12-11"), ["2026-12-09", "2026-12-10"]);
  assert.deepEqual(datesIn("không có ngày", "2026-12-11"), []);
});

test("Thủ thư: bảng Markdown thành dòng 'Tiêu đề giá trị', mỗi mục ## là một đoạn có loại / ngày / bằng chứng", () => {
  const lines = plainLines("| Hạng | Mã |\n|---|---|\n| 2 | [[VPL]] |\n- **Ý** chính.");
  assert.deepEqual(lines, ["Hạng 2 · Mã VPL", "Ý chính."]);
  const md = `---\ntype: "phien"\ndate: "2026-12-10"\nasOf: "2026-12-10"\nevidence: "MÔ TẢ"\n---\n\n# Phiên 2026-12-10\n\nMở đầu.\n\n## Thị trường\n- Yếu.\n`;
  const ps = passagesOf(`00-Phien/Phiên 2026-12-10.md`, md);
  assert.deepEqual(ps.map((p) => p.heading), ["Tổng quan", "Thị trường"]);
  assert.equal(ps[1].type, "phien"); assert.equal(ps[1].date, "2026-12-10"); assert.equal(ps[1].evidence, "MÔ TẢ");
});

test("Thủ thư: R37 phủ từ khoá, R38 đúng ngày, R32/D4 bỏ ghi chú hỏi đáp; chỉ mục cũ khi kho đổi", async () => {
  const vault = await buildVault();
  await vault.write(`${BRAIN_ROOT}/70-Hoi-dap/2026-12-10.md`, `---\ntype: "hoi-dap"\nevidence: "${EVIDENCE.QA ?? "HỎI ĐÁP"}"\n---\n\n# Hỏi đáp\n\n## Câu\n- ngựa vằn ngựa vằn\n`);
  const lib = createLibrarian({ getVault: () => vault });
  assert.equal((await lib.search("ngựa vằn", { today: "2026-12-11" })).hits.length, 0, "ghi chú hỏi đáp không bao giờ là nguồn");
  // R37: "lãi suất fed" — không đoạn nào có đủ ≥ 2/3 từ → không trích bừa.
  assert.equal((await lib.search("lãi suất fed tăng", { today: "2026-12-11" })).hits.length, 0);
  // R38: nêu ngày → chỉ ghi chú phiên đúng ngày; ngày không có phiên → missingDates.
  const d9 = await lib.search("phiên 09/12 danh mục", { today: "2026-12-11" });
  assert.ok(d9.hits.length); assert.ok(d9.hits.every((h) => h.type === "phien" && h.date === "2026-12-09"));
  assert.match(d9.hits[0].heading, /^Danh mục/);
  assert.deepEqual((await lib.search("phiên 05/12", { today: "2026-12-11" })).missingDates, ["2026-12-05"]);
  assert.equal(d9.latestSession, "2026-12-10");
});

test("Thủ thư: R39 câu hỏi hiện tại bỏ ghi chú phiên/mã cũ quá 7 ngày", async () => {
  const vault = createVault();
  const mk = (date) => `---\ntype: "phien"\ndate: "${date}"\nasOf: "${date}"\nevidence: "MÔ TẢ"\n---\n\n# Phiên ${date}\n\n## Thị trường\n- Thị trường hưng phấn mạnh.\n- Dòng tiền vào.\n`;
  await vault.write(`${BRAIN_ROOT}/00-Phien/Phiên 2026-11-20.md`, mk("2026-11-20"));
  await vault.write(`${BRAIN_ROOT}/00-Phien/Phiên 2026-12-10.md`, mk("2026-12-10").replace("hưng phấn mạnh", "yếu"));
  const lib = createLibrarian({ getVault: () => vault });
  const r = await lib.search("thị trường hưng phấn", { today: "2026-12-11" });
  assert.ok(r.hits.every((h) => h.date === "2026-12-10"));
  const old = await lib.search("phiên 20/11 thị trường hưng phấn", { today: "2026-12-11" });
  assert.equal(old.hits[0].date, "2026-11-20");
});

test("Điều phối: không có Thủ thư → giữ nguyên bậc A (tier A), hợp đồng AskAnswer không đổi", async () => {
  const a = A("MARKET");
  const r = await orchestrate({ question: "thị trường hôm nay", a, librarian: null });
  assert.deepEqual(r, { ...a, tier: "A" });
});

test("Điều phối: R41 hàng hoá / tiền số → nói rõ kho chưa có, dẫn tới tab Thế giới; R40 từ khoá ép thử bậc B", async () => {
  const lib = createLibrarian({ getVault: () => createVault() });
  const g = await orchestrate({ question: "giá vàng hôm nay", a: A("MARKET"), librarian: lib });
  assert.equal(g.tier, "B0"); assert.equal(g.intent, "NO_NOTE"); assert.deepEqual(g.focus, { tab: "ket-noi-the-gioi" }); assert.deepEqual(g.sources, []);
  assert.ok(NO_NOTE_TOPICS.test("gia vang")); assert.ok(!NO_NOTE_TOPICS.test("ngan hang"));
  for (const q of ["tin tuc vic", "vi sao vpl", "hoi cuu dieu uoc", "phien 09/12 co gi"]) assert.ok(OVERRIDE_B.test(q), q);
  assert.ok(!OVERRIDE_B.test("thi truong hom nay"));
});

test("Điều phối: bậc B trích ghi chú có nhãn bằng chứng + ngày dữ liệu; danh mục gom gọn; phiên không có → B0", async () => {
  const vault = await buildVault();
  const lib = createLibrarian({ getVault: () => vault });
  const base = { librarian: lib, today: "2026-12-10", log: quiet };
  const p9 = await orchestrate({ ...base, question: "phiên 09/12 danh mục có gì", a: A("UNKNOWN") });
  assert.equal(p9.tier, "B"); assert.equal(p9.intent, "BRAIN");
  assert.match(p9.text, /^Theo ghi chú Phiên 2026-12-09 › Danh mục Elite HL \(THĂM DÒ, dữ liệu 09\/12\): \d+ mã [A-Z]{3} [\d,]+%/);
  assert.ok(p9.sources.some((s) => s.asOf === "2026-12-09"));
  const p5 = await orchestrate({ ...base, question: "phiên 05/12 danh mục có gì", a: A("UNKNOWN") });
  assert.equal(p5.tier, "B0"); assert.equal(p5.intent, "NO_SESSION"); assert.match(p5.text, /không có ghi chú phiên 05\/12/);
  const ev = await orchestrate({ ...base, question: "sự kiện vĩ mô sắp tới", a: A("MACRO", "Vĩ mô ở tab Vĩ mô. Tôi đưa bạn tới đó.", { tab: "vi-mo" }) });
  assert.equal(ev.tier, "B"); assert.match(ev.text, /Sự kiện sắp tới \(MÔ TẢ/); assert.match(ev.text, /29\/12\/2026 · GSO cong bo CPI/);
  assert.deepEqual(ev.focus, { tab: "vi-mo" }, "câu dẫn đường giữ focus của bậc A");
  assert.match(ev.text, /Tôi đưa bạn tới đó\.$/);
  for (const r of [p9, ev]) assert.ok(r.text.length <= 480 + 40, r.text.length);
});

test("Điều phối: mã cụ thể — 'tin' lấy mục Xúc tác của chính mã, 'vì sao' lấy dòng có mã; giữ câu bậc A ở đầu", async () => {
  const vault = await buildVault();
  const lib = createLibrarian({ getVault: () => vault });
  const d = dec(), held = heldOf(d);
  const base = { librarian: lib, today: "2026-12-10", heldHl: held, tickersIn: ["VPL"], log: quiet };
  const a = A("TICKER", "VPL đang trong danh mục Elite HL.", { tab: "elite10", ticker: "VPL" });
  const news = await orchestrate({ ...base, question: "tin tức VPL", a });
  assert.equal(news.tier, "B"); assert.ok(news.text.startsWith(a.text)); assert.match(news.text, /Xúc tác tin tức/); assert.deepEqual(news.focus, a.focus);
  const why = await orchestrate({ ...base, question: "vì sao VPL vào danh mục", a });
  assert.equal(why.tier, "B"); assert.match(why.text, /VPL/); assert.ok(why.sources.length >= 2);
  assert.ok(why.text.length <= a.text.length + 1 + 360, why.text.length);
  // Mã đang giữ, câu hỏi thường → bậc A đã đủ.
  assert.equal((await orchestrate({ ...base, question: "VPL thế nào", a })).tier, "A");
});

test("Điều phối: rosterOf chỉ gom mục danh mục ≥ 3 mã; composeB bỏ qua điểm thấp", () => {
  assert.equal(rosterOf({ heading: "Thị trường", lines: [] }), null);
  const p = { heading: "Danh mục Elite HL", lines: ["Tiền mặt 4,8% · đầu tư 95,2%.", "Hạng 1 · Mã VPI · Tỷ trọng 11,6%", "Hạng 2 · Mã VPL · Tỷ trọng 15,0%", "Hạng 3 · Mã NAF · Tỷ trọng 10,7%"] };
  assert.equal(rosterOf(p), "3 mã VPI 11,6%, VPL 15,0%, NAF 10,7%; Tiền mặt 4,8% · đầu tư 95,2%");
  assert.equal(composeB({ hits: [{ ...p, score: 0.5 }], terms: [] }), null);
  assert.equal(clip("một hai ba bốn năm", 100), "một hai ba bốn năm"); assert.equal(clip("một hai ba bốn năm", 12), "một hai ba…");
});

test("AI Thần đèn ask: có Thủ thư → thêm trường tier, các trường hợp đồng AskAnswer giữ nguyên", async () => {
  const vault = await buildVault();
  const svc = createGenieService({ getDecision: () => ({ decision: async () => dec() }), getTopbar: async () => FX.topbar, getVnCloses: async () => [],
    librarian: createLibrarian({ getVault: () => vault }), log: quiet });
  for (const q of ["thị trường hôm nay", "VPL thế nào", "phiên 09/12 danh mục có gì", "giá vàng"]) {
    const r = await svc.ask(q);
    for (const k of ["version", "intent", "text", "focus", "sources", "genieState", "tier"]) assert.ok(k in r, `${q}: thiếu ${k}`);
    assert.ok(["A", "B", "B0"].includes(r.tier), q);
    assert.ok(Array.isArray(r.sources) && r.sources.every((s) => s.id && s.labelVi), q);
  }
});
