// Hội đồng phương pháp M1 (FEATURE_BRAIN_COUNCIL): sổ phương pháp, 5 trạng thái chung, chuyển Cycle3D và engine Price Action thật.
import test from "node:test";
import assert from "node:assert/strict";
import { METHODS, STATES, dirOf, fromCycle3d, fromPriceAction, methodById, reading, voting, EVIDENCE_STATUS } from "../src/market/brain/council/methods.js";
// Engine Price Action thật (TypeScript): Node ≥ 22.18 tự bỏ kiểu. Node cũ hơn → bỏ qua đúng phần chạy engine, phần còn lại vẫn chạy.
const PA = await import("../../src/lib/price-action/index.ts").catch(() => null);
const FIX = await import("../../src/lib/price-action/paParityFixture.ts").catch(() => null);

test("Sổ phương pháp: id duy nhất, loại A/B/C, kiểm định có trạng thái hợp lệ, sách là từ khoá đã bỏ dấu", () => {
  const ids = METHODS.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const m of METHODS) {
    assert.ok(["A", "B", "C"].includes(m.kind), m.id);
    assert.ok(EVIDENCE_STATUS[m.evidence.status], m.id);
    assert.ok(m.books.length > 0, m.id);
    for (const b of m.books) assert.equal(b, b.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), `${m.id}: ${b}`);
    if (m.kind === "C") { assert.equal(voting(m), false); assert.ok(m.questions.length > 0); } else assert.equal(voting(m), true);
  }
  // Kiểm định đã chạy trên main: không phương pháp nào "Đạt".
  assert.equal(METHODS.filter((m) => m.evidence.status === "pass").length, 0);
  assert.equal(methodById("price-action").evidence.test, "PA-VOL-r1");
});

test("Trạng thái chung và hướng", () => {
  assert.deepEqual(STATES.map(dirOf), [1, 1, -1, -1, 0]);
  assert.equal(reading("khong-co", { state: "TANG" }), null);
  const r = reading("wyckoff", { state: "LẠ", labelVi: "x".repeat(200), invalidation: Number.NaN, date: "2026-12-22T10:00:00Z" });
  assert.equal(r.state, "KHONG_RO"); assert.equal(r.labelVi.length, 80); assert.equal(r.invalidation, null); assert.equal(r.date, "2026-12-22");
  assert.equal(r.frame, "W");
});

test("Cycle3D → Wyckoff / Elliott / Weinstein / chu kỳ: ưu tiên khung tuần, bỏ nhãn trống và trường phái lạ, từ khoá theo nhãn", () => {
  const v = (school, nativeLabel, state, barDate, invalidation = null) => ({ school, nativeLabel, state, barDate, invalidation });
  const c3d = { asOf: "2026-12-19", views: {
    W: [v("wyckoff", "acc-C", "TICH_LUY", "2026-12-15", 24500), v("elliott", "Minor 3", "TANG", "2026-12-15"), v("weinstein", "—", "KHONG_RO", "2026-12-15"), v("cong0", "x", "TANG", "2026-12-15")],
    D: [v("weinstein", "Stage 4", "GIAM", "2026-12-19"), v("timeCycle", "φ=10°", "LẠ", "2026-12-19")],
  } };
  const rs = fromCycle3d(c3d);
  assert.deepEqual(rs.map((r) => [r.method, r.frame, r.state]), [["wyckoff", "W", "TICH_LUY"], ["elliott", "W", "TANG"], ["weinstein", "D", "GIAM"]]);
  assert.equal(rs[0].invalidation, 24500);
  assert.ok(rs[0].terms.includes("spring"));
  assert.ok(rs[1].terms.includes("sóng đẩy"));
  assert.deepEqual(fromCycle3d(null), []);
});

test("Price Action: chạy engine thật trên chuỗi đối chiếu → một nhận định khung ngày", { skip: !(PA && FIX) && "Node chưa chạy được TypeScript" }, () => {
  const bars = FIX.paParityBars();
  const res = PA.analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars.at(-1).date, isIndex: false, limitPct: 0.07 });
  assert.equal(res.status, "ready");
  const r = fromPriceAction(res);
  assert.equal(r.method, "price-action"); assert.equal(r.frame, "D"); assert.ok(STATES.includes(r.state));
});

test("Price Action: setup gần nhất quyết định chiều, setup cũ hơn 5 phiên thì theo xu hướng", () => {
  // Setup giả: một setup bán xác nhận ở nến cuối → GIAM, mức vô hiệu theo setup.
  const fake = { status: "ready", engineVersion: "pa-book-2.0.1", trend: { state: "bullish", asOfIndex: 100, asOfDate: "2026-12-22" },
    setups: [{ state: "forming", direction: "bearish", kind: "REVERSAL_AT_RESISTANCE", patternId: "PIN_BAR", confirmedIndex: 100, confirmedDate: "2026-12-22", invalidationLevel: 30100 },
      { state: "triggered", direction: "bullish", kind: "CONTINUATION_IN_TREND", patternId: "NR7", confirmedIndex: 90, confirmedDate: "2026-12-08", invalidationLevel: 27000 }] };
  const f = fromPriceAction(fake);
  assert.deepEqual([f.state, f.invalidation, f.labelVi], ["GIAM", 30100, "pin bar giảm tại vùng kháng cự"]);
  assert.deepEqual(f.terms, ["pin bar"]);
  // Setup cũ hơn 5 phiên không tính → theo xu hướng.
  const old = fromPriceAction({ ...fake, setups: [fake.setups[1]] });
  assert.deepEqual([old.state, old.labelVi], ["TANG", "Xu hướng cấu trúc tăng"]);
  assert.equal(fromPriceAction({ status: "invalid" }), null);
});
