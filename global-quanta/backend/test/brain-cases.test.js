// Sổ tình huống (T-132, phương án C PR C3, FEATURE_BRAIN_CASES): máy đo Cycle3D tuần đổi nhãn → tình huống kèm giá ngày đó và định nghĩa sách;
// chấm sau 5 và 20 phiên (đúng / sai hướng, vượt VN-Index), giữ cả ca sai; lần đầu chỉ ghi nhớ; một lần / ngày giao dịch từ 16:45.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createCaseLedger, caseToolProvider, metersOf, expectOf, groupOf, conceptTerms, CASES_STATE } from "../src/market/brain/cases.js";

const quiet = { warn() {}, info() {}, log() {} };
const day = (k) => new Date(Date.UTC(2026, 9, 1) + k * 864e5).toISOString().slice(0, 10);
const bars = (base, step) => Array.from({ length: 60 }, (_, k) => ({ date: day(k), close: Math.round(base * (1 + step) ** k * 100) / 100 }));
const SERIES = { VNINDEX: bars(1200, 0.001), HPG: bars(25000, 0.005), FPT: bars(150000, -0.004) };
const view = (school, nativeLabel, state, d) => ({ school, frame: "W", nativeLabel, state, barDate: d });

test("metersOf, hướng máy đo, nhóm nhãn, từ tra sách", () => {
  const c = { views: { W: [view("wyckoff", "acc-C", "TICH_LUY", day(3)), view("elliott", "Minor 3", "TANG", day(3)), view("cong0", "x", "TANG", day(3)), view("weinstein", "—", "KHONG_RO", day(3))] } };
  assert.deepEqual(metersOf(c).map((m) => m.school), ["wyckoff", "elliott"]);
  assert.deepEqual([expectOf("TICH_LUY"), expectOf("PHAN_PHOI"), expectOf("KHONG_RO")], [1, -1, 0]);
  assert.equal(groupOf("elliott", "Minor 3"), "3"); assert.equal(groupOf("timeCycle", "φ=10° P=40", "TANG"), "tăng");
  assert.deepEqual(conceptTerms("wyckoff", "acc-C"), ["accumulation phase C", "accumulation", "spring"]);
  assert.deepEqual(conceptTerms("elliott", "Minor 3"), ["sóng 3", "wave 3"]);
});

test("Sổ: tắt → không chạy; lần đầu chỉ nhớ; đổi nhãn → tình huống kèm sách; chấm 5 / 20 phiên, giữ ca sai; ghi ghi chú; công cụ trả ví dụ", async () => {
  let on = false, k = 3;
  const labels = { HPG: ["acc-B", "TICH_LUY"], FPT: ["dist-B", "PHAN_PHOI"] };
  const vault = createVault();
  const L = createCaseLedger({ enabled: () => on, getVault: () => vault, tickers: async () => ["HPG", "FPT", "XYZ"], log: quiet,
    cycle3d: async (t) => (labels[t] ? { views: { W: [view("wyckoff", labels[t][0], labels[t][1], day(k))] } } : null),
    series: async (t) => ({ bars: SERIES[t] ?? [] }),
    concepts: async (term) => (term === "spring" ? [{ name: "Spring", path: "86-Ban-do-khai-niem/Spring.md", books: [{ title: "Wyckoff VSA", cards: [{ pages: [41], statement: "Spring phá đáy rồi quay lại" }] }] }] : []) });
  assert.equal(await L.run(), null);
  on = true;
  assert.deepEqual(await L.run(), { tickers: 3, cases: 0 }, "lần đầu chỉ ghi nhớ");
  k = 5; labels.HPG = ["acc-C", "TICH_LUY"]; labels.FPT = ["acc-C", "TICH_LUY"];
  assert.deepEqual(await L.run(), { tickers: 3, cases: 2 });
  assert.deepEqual(await L.run(), { tickers: 3, cases: 0 }, "không ghi trùng");
  const st = await vault.readJson(CASES_STATE);
  assert.equal(st.cases[0].from, "acc-B"); assert.equal(st.cases[0].close0, SERIES.HPG[5].close);
  assert.deepEqual(st.cases[0].book, { concept: "Spring", path: "86-Ban-do-khai-niem/Spring.md", book: "Wyckoff VSA", pages: [41], statement: "Spring phá đáy rồi quay lại" });
  assert.deepEqual(await L.score(), { scored: 4 });
  assert.deepEqual(await L.score(), { scored: 0 });
  const s = await L.summary({ school: "wyckoff" });
  const g = s.groups.find((x) => x.group === "acc-C");
  assert.equal(g.cases, 2); assert.equal(g.horizons[5].rightWay, 1); assert.equal(g.horizons[5].wrongWay, 1, "FPT giảm dù máy đo tích luỹ: ca sai vẫn giữ");
  const ex = await L.examples({ school: "wyckoff" });
  assert.deepEqual(ex.map((c) => c.ticker).sort(), ["FPT", "HPG"]);
  const md = await vault.read(`${BRAIN_ROOT}/87-So-tinh-huong/Wyckoff.md`);
  assert.match(md, /acc-C: 2 tình huống · 5 phiên: 1\/2 đúng hướng/); assert.match(md, /sai hướng/); assert.match(md, /Sách: Wyckoff VSA, tr\. 41/);
  const T = caseToolProvider(L, { enabled: () => true });
  const r = await T.exec("case_examples", { school: "wyckoff", group: "acc-C", ticker: "hpg" });
  assert.equal(r.data.examples.length, 1); assert.equal(r.data.examples[0].scores[20].outcome, "dung-huong");
});

test("tick: một lần mỗi ngày giao dịch từ 16:45", async () => {
  let t = Date.parse("2026-12-18T16:30:00+07:00");
  const vault = createVault();
  const L = createCaseLedger({ enabled: () => true, getVault: () => vault, now: () => t, tickers: async () => [], log: quiet });
  assert.equal(await L.tick(), null);
  t = Date.parse("2026-12-18T16:50:00+07:00");
  assert.deepEqual(await L.tick(), { run: { tickers: 0, cases: 0 }, score: { scored: 0 } });
  assert.equal(await L.tick(), null);
});
