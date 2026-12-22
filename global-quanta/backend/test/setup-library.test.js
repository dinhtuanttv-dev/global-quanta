// Thư viện setup đợt 1 (T-206, FEATURE_TA_SETUP_LIBRARY): sổ setup, ghép với sổ phương pháp Hội đồng, luật VSA theo câu sách, quét pa-book-2 thật.
// Thư viện viết bằng TypeScript (src/lib/setup-library): Node ≥ 22.18 tự bỏ kiểu, như brain-council-methods.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { METHODS, EVIDENCE_STATUS, methodById } from "../src/market/brain/council/methods.js";

const LIB = await import("../../src/lib/setup-library/index.ts").catch(() => null);
const PA = await import("../../src/lib/price-action/index.ts").catch(() => null);
const FIX = await import("../../src/lib/price-action/paParityFixture.ts").catch(() => null);
const skip = !LIB || !PA || !FIX ? "Node chưa tự bỏ kiểu TypeScript (cần ≥ 22.18)" : false;

/** Chuỗi nền 25 phiên phẳng (thân 100, KL 1.000) để chèn một nến thử ở cuối. */
function flat(n = 25, { vol = 1000 } = {}) {
  const out = [];
  const d = new Date(Date.UTC(2026, 0, 5));
  for (let i = 0; out.length < n; i++) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
      const up = out.length % 2 === 0;
      out.push({ date: d.toISOString().slice(0, 10), open: up ? 10_000 : 10_100, close: up ? 10_100 : 10_000, high: 10_200, low: 9_900, volume: vol });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
const nextDate = (bars) => { const d = new Date(`${bars.at(-1).date}T00:00:00Z`); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10); };
const withBar = (bars, bar) => [...bars, { date: nextDate(bars), ...bar }];
const rules = (bars, opts) => LIB.detectVsaUneeb(bars, opts).filter((h) => h.index === bars.length - 1 - (opts?.isClosed === false ? 1 : 0)).map((h) => h.rule).sort();
/** Chỉ giữ các luật đợt 1 (đợt 2 thêm luật nỗ lực / kết quả, giả lực đẩy có thể khớp cùng nến; test riêng ở setup-library-dot2.test.js). */
const DOT1 = new Set(["down-thrust", "selling-climax", "no-supply", "upthrust", "buying-climax", "no-demand"]);
const rules1 = (bars, opts) => rules(bars, opts).filter((r) => DOT1.has(r));

test("Sổ setup: 15–30 setup, id duy nhất, phương pháp có trong sổ Hội đồng (hoặc chưa có thành viên), nhãn hợp lệ", { skip }, () => {
  const L = LIB.SETUP_LIBRARY;
  assert.ok(L.length >= 15 && L.length <= 30, `số setup ${L.length}`);
  assert.equal(new Set(L.map((s) => s.id)).size, L.length);
  for (const s of L) {
    if (s.methodId !== null) assert.ok(methodById(s.methodId), `${s.id}: phương pháp ${s.methodId} phải có trong council/methods.js`);
    assert.ok(EVIDENCE_STATUS[s.evidence.status] && s.evidence.status !== "na", s.id);
    assert.ok(s.directions.length > 0, s.id);
    for (const d of s.evidence.directions) assert.ok(s.directions.includes(d), `${s.id}: chiều kiểm định ${d}`);
    assert.ok(s.book.title && s.book.quote.length >= 10, s.id);
    assert.ok(s.ruleVi.length > 10, s.id);
    // Có kiểm định thì phải ghi được mã, ngày, tài liệu; chưa kiểm thì không gắn tên kiểm định.
    if (s.evidence.status === "untested") { assert.equal(s.evidence.test, null, s.id); assert.equal(s.evidence.directions.length, 0, s.id); }
    else { assert.ok(s.evidence.test && s.evidence.date && s.evidence.doc && s.evidence.directions.length > 0, s.id); }
  }
  // Kiểm định đã chạy trên main: không setup nào "Đạt" (cùng kết luận với sổ phương pháp).
  assert.equal(L.filter((s) => s.evidence.status === "pass").length, 0);
  assert.equal(METHODS.filter((m) => m.evidence.status === "pass").length, 0);
});

test("Ghép với Hội đồng: setup Price Action mang đúng kiểm định của phương pháp price-action (PA-VOL-r1 không đạt)", { skip }, () => {
  const pa = methodById("price-action");
  const paSetups = LIB.SETUP_LIBRARY.filter((s) => s.methodId === "price-action");
  assert.equal(paSetups.length, 9);
  for (const s of paSetups) {
    assert.equal(s.engine, "pa-book-2");
    assert.equal(s.evidence.status, pa.evidence.status, s.id);
    assert.equal(s.evidence.test, pa.evidence.test, s.id);
    assert.equal(s.evidence.date, pa.evidence.date, s.id);
    assert.deepEqual([...s.evidence.directions], ["bullish"], `${s.id}: PA-VOL-r1 chỉ kiểm chiều mua`);
  }
  // Setup VSA: trang sách có thật, chưa kiểm.
  const vsa = LIB.SETUP_LIBRARY.filter((s) => s.engine === "vsa-uneeb-1");
  assert.equal(vsa.length, 14);
  for (const s of vsa) { assert.equal(s.methodId, "wyckoff"); assert.equal(typeof s.book.page, "number"); assert.equal(s.evidence.status, "untested"); }
  assert.deepEqual(vsa.map((s) => s.book.page).sort((a, b) => a - b), [26, 27, 29, 30, 30, 31, 35, 36, 38, 39, 40, 41, 60, 71]);
});

test("Nhãn theo chiều: chiều chưa kiểm là \"Chưa kiểm\" dù setup có kiểm định chiều kia", { skip }, () => {
  const pin = LIB.setupById("pa.pin-bar");
  assert.equal(LIB.evidenceFor(pin, "bullish"), "fail");
  assert.equal(LIB.evidenceFor(pin, "bearish"), "untested");
  assert.equal(LIB.evidenceFor(LIB.setupById("vsa.no-demand"), "bearish"), "untested");
  assert.equal(LIB.citationVi(pin), "Price Action – Hành động giá chuyên sâu, Tập 2 (chưa đối chiếu trang)");
  assert.equal(LIB.citationVi(LIB.setupById("vsa.no-supply")), "Phương pháp Wyckoff VSA, Muhammad Uneeb, tr. 30");
});

test("Bảng chuyển pa-book-2 → thư viện: đủ 9 mẫu tạo setup, mã định nghĩa trùng mẫu hình engine sinh ra", { skip }, () => {
  const map = LIB.PA_PATTERN_TO_SETUP;
  assert.equal(Object.keys(map).length, 9);
  for (const id of Object.values(map)) assert.ok(LIB.setupById(id), id);
  assert.equal(map.TREND_BAR, undefined);
  assert.equal(map.OUTSIDE_BAR, undefined);
  // Mẫu hình engine sinh ra trên chuỗi cố định mang đúng `definition` ghi trong thư viện.
  let seen = 0;
  for (const seed of [7, 11, 5, 3, 9]) {
    const bars = FIX.paParityBars(seed);
    const res = PA.analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars.at(-1).date, isIndex: false, limitPct: 0.07 });
    for (const p of res.patterns) {
      const id = map[p.id];
      if (!id) continue;
      assert.equal(p.evidence.definition, LIB.setupById(id).definition, `${p.id}`);
      seen++;
    }
  }
  assert.ok(seen > 0, "chuỗi cố định phải sinh ít nhất một mẫu hình");
});

test("VSA tr. 30 No Supply: nến giảm thân nhỏ đuôi dưới dài hơn, KL thấp hơn CẢ 2 nến trước", { skip }, () => {
  const base = flat();
  const bar = { open: 10_060, close: 10_040, high: 10_080, low: 9_950, volume: 900 };
  assert.deepEqual(rules1(withBar(base, bar)), ["no-supply"]);
  // Bằng khối lượng một nến trước → không phải "thấp hơn 2 nến trước đó".
  assert.deepEqual(rules1(withBar(base, { ...bar, volume: 1000 })), []);
  // Nến tăng cùng hình → không phải No Supply.
  assert.deepEqual(rules1(withBar(base, { ...bar, open: 10_040, close: 10_060 })), []);
  // Đuôi trên dài hơn → không phải "đuôi nến hướng xuống".
  assert.deepEqual(rules1(withBar(base, { open: 10_060, close: 10_040, high: 10_180, low: 10_020, volume: 900 })), []);
});

test("VSA tr. 40 No Demand: nến tăng thân nhỏ râu trên dài hơn, KL thấp hơn 2 nến trước", { skip }, () => {
  const base = flat();
  assert.deepEqual(rules1(withBar(base, { open: 10_040, close: 10_060, high: 10_160, low: 10_020, volume: 800 })), ["no-demand"]);
  // Thân 50% biên độ: không phải thân nhỏ.
  assert.deepEqual(rules1(withBar(base, { open: 10_000, close: 10_100, high: 10_160, low: 9_960, volume: 800 })), []);
});

test("VSA tr. 26 / 35: Down Thrust và Upthrust = pin bar (pa-book-2) + KL cao hơn trung bình 20 phiên", { skip }, () => {
  const base = flat();
  const bullPin = { open: 10_150, close: 10_180, high: 10_200, low: 9_500, volume: 1500 };
  assert.deepEqual(rules1(withBar(base, bullPin)), ["down-thrust"]);
  assert.deepEqual(rules1(withBar(base, { ...bullPin, volume: 900 })), [], "KL thấp: không phải lực đẩy");
  const bearPin = { open: 10_050, close: 10_020, high: 10_700, low: 10_000, volume: 1500 };
  assert.deepEqual(rules1(withBar(base, bearPin)), ["upthrust"]);
});

test("VSA tr. 27 / 36: cao trào bán / mua — thân dài, bấc 25–50% thân, KL cao", { skip }, () => {
  const base = flat();
  // Nến giảm thân 400 (> TB 100), bấc dưới 120 = 30% thân.
  const sc = { open: 10_400, close: 10_000, high: 10_420, low: 9_880, volume: 2500 };
  assert.deepEqual(rules1(withBar(base, sc)), ["selling-climax"]);
  assert.deepEqual(rules1(withBar(base, { ...sc, low: 9_960 })), [], "bấc 10% thân: ngoài 25–50%");
  assert.deepEqual(rules1(withBar(base, { ...sc, low: 9_700 })), [], "bấc 75% thân: ngoài 25–50%");
  // Nến tăng thân 400, đóng trên đỉnh trước (10.200), bấc trên 120 = 30% thân.
  const bc = { open: 9_900, close: 10_300, high: 10_420, low: 9_880, volume: 2500 };
  assert.deepEqual(rules1(withBar(base, bc)), ["buying-climax"]);
  assert.deepEqual(rules1(withBar(base, { ...bc, open: 9_750, close: 10_150, high: 10_270 })), [], "đóng dưới đỉnh nến trước");
});

test("VSA: không nhìn trước, nến chưa đóng bị bỏ, thiếu 20 phiên thì không ra gì", { skip }, () => {
  const bars = FIX.paParityBars(7);
  const full = LIB.detectVsaUneeb(bars);
  for (const k of [60, 120, 180]) {
    const part = LIB.detectVsaUneeb(bars.slice(0, k)).map((h) => `${h.index}|${h.rule}`);
    assert.deepEqual(part, full.filter((h) => h.index < k).map((h) => `${h.index}|${h.rule}`), `cắt ở ${k}`);
  }
  const open = LIB.detectVsaUneeb(bars, { isClosed: false });
  assert.ok(open.every((h) => h.index < bars.length - 1));
  assert.deepEqual(LIB.detectVsaUneeb(bars.slice(0, 20)), []);
});

test("Quét một mã: gộp pa-book-2 + VSA, mới nhất trước, mặc định chỉ hiện dòng đã kiểm", { skip }, () => {
  let checked = 0;
  for (const seed of [7, 11, 5, 3, 9]) {
    const bars = FIX.paParityBars(seed);
    const res = PA.analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars.at(-1).date, isIndex: false, limitPct: 0.07 });
    const hits = LIB.scanSetupLibrary({ bars, priceAction: res });
    for (let i = 1; i < hits.length; i++) assert.ok(hits[i - 1].index >= hits[i].index);
    assert.equal(new Set(hits.map((h) => h.key)).size, hits.length, "khoá duy nhất");
    for (const h of hits) {
      const def = LIB.setupById(h.setupId);
      assert.equal(h.evidence, LIB.evidenceFor(def, h.direction));
      assert.ok(!/xác suất|độ tin cậy|\d+\/99/.test(`${h.basisVi} ${h.evidenceVi}`), "không điểm, không xác suất");
    }
    const vis = LIB.visibleHits(hits);
    assert.ok(vis.length > 0 && vis.length < hits.length, `seed ${seed}: bộ lọc mặc định phải giữ một phần`);
    assert.ok(hits.some((h) => h.engine === "vsa-uneeb-1") && hits.some((h) => h.engine === "pa-book-2"), `seed ${seed}: đủ hai engine`);
    assert.ok(vis.every((h) => h.evidence !== "untested"));
    assert.ok(vis.every((h) => h.engine === "pa-book-2" && h.direction === "bullish"), "đợt 1: chỉ PA chiều mua có kiểm định");
    assert.equal(LIB.visibleHits(hits, { includeUntested: true }).length, hits.length);
    const recent = LIB.scanSetupLibrary({ bars, priceAction: res }, { recentBars: 20 });
    assert.ok(recent.every((h) => bars.length - 1 - h.index < 20));
    checked += hits.length;
  }
  assert.ok(checked > 0, "chuỗi cố định phải sinh dòng nhật ký");
  // Engine không sẵn sàng → không có dòng PA, VSA vẫn quét.
  assert.deepEqual(LIB.hitsFromPriceAction(null), []);
  assert.deepEqual(LIB.hitsFromPriceAction({ status: "invalid", setups: [] }), []);
});

test("Danh sách chưa mã hoá có lý do; nhãn chung không gọi là tín hiệu", { skip }, () => {
  assert.ok(LIB.SETUP_BACKLOG.length >= 5);
  for (const b of LIB.SETUP_BACKLOG) assert.ok(b.nameVi && b.source && b.reasonVi.length > 10, b.nameVi);
  assert.match(LIB.SETUP_LIBRARY_LABEL_VI, /Chưa setup nào đạt kiểm định/);
  assert.match(LIB.SETUP_LIBRARY_LABEL_VI, /Không phải khuyến nghị/);
});
