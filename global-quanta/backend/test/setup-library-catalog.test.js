// Thư viện setup T-208: mã chuẩn (HỌ-Rnn / HỌ-Cnn + mũi tên, cặp gương chung số), nến mẫu, sao thị trường Việt Nam (đủ 4 điều kiện, không điểm).
// Thư viện viết bằng TypeScript (src/lib/setup-library): Node ≥ 22.18 tự bỏ kiểu.
import test from "node:test";
import assert from "node:assert/strict";

const LIB = await import("../../src/lib/setup-library/index.ts").catch(() => null);
const FIX = await import("../../src/lib/price-action/paParityFixture.ts").catch(() => null);
const PA = await import("../../src/lib/price-action/index.ts").catch(() => null);
const skip = !LIB || !FIX || !PA ? "Node chưa tự bỏ kiểu TypeScript (cần ≥ 22.18)" : false;

test("Mã chuẩn: 28 setup → 20 mã, mỗi setup đúng một mã, đúng dạng, mũi tên khớp chiều của setup", { skip }, () => {
  const all = LIB.SETUP_CODES.flatMap((c) => c.setups.map((s) => ({ ...s, code: c.code })));
  assert.equal(LIB.SETUP_CODES.length, 20);
  assert.equal(all.length, LIB.SETUP_LIBRARY.length);
  assert.deepEqual(new Set(all.map((s) => s.id)), new Set(LIB.SETUP_LIBRARY.map((d) => d.id)));
  assert.equal(new Set(LIB.SETUP_CODES.map((c) => c.code)).size, 20, "mã gốc không trùng");
  for (const s of all) {
    assert.match(s.code, /^(PA|VSA|NN|DV)-[RC]\d{2}$/, s.code);
    const d = LIB.setupById(s.id);
    const want = d.directions.length === 2 ? "↕" : d.directions[0] === "bullish" ? "↑" : "↓";
    assert.equal(s.arrow, want, `${s.id}: mũi tên phải khớp chiều`);
    assert.equal(s.code[s.code.indexOf("-") + 1], d.role === "reversal" ? "R" : "C", `${s.id}: R = đảo chiều, C = tiếp diễn`);
    const fam = { "pa-book-2": "PA", "vsa-uneeb-1": "VSA", "candle-tudela-1": "NN", "darvas-1": "DV" }[d.engine];
    assert.equal(LIB.familyOfCode(s.code), fam, s.id);
  }
  // Cặp gương: một mã hai setup thì một ↑ một ↓, cùng vai trò.
  for (const c of LIB.SETUP_CODES.filter((x) => x.setups.length === 2)) {
    assert.deepEqual(c.setups.map((s) => s.arrow).sort(), ["↑", "↓"], c.code);
    assert.equal(new Set(c.setups.map((s) => LIB.setupById(s.id).role)).size, 1, c.code);
  }
  assert.equal(LIB.setupCode("vsa.down-thrust"), "VSA-R01↑");
  assert.equal(LIB.setupCode("vsa.upthrust"), "VSA-R01↓");
  assert.equal(LIB.setupCode("pa.pin-bar"), "PA-R01↕");
  assert.equal(LIB.setupCode("pa.pin-bar", "bearish"), "PA-R01↓");
});

test("Nến mẫu: mọi mã có hình; lật chiều giữ cao ≥ thấp và đổi màu nến tín hiệu", { skip }, () => {
  for (const c of LIB.SETUP_CODES) {
    for (const dir of ["bullish", "bearish"]) {
      const g = LIB.glyphFor(c.code, dir);
      assert.ok(g && g.candles.length > 0, `${c.code} ${dir}`);
      for (const [o, h, l, cl] of g.candles) {
        assert.ok(h >= Math.max(o, cl) - 1e-9 && l <= Math.min(o, cl) + 1e-9, `${c.code} ${dir}: cao/thấp bao thân`);
        for (const v of [o, h, l, cl]) assert.ok(v >= 0 && v <= 10, `${c.code}: trong thang 0–10`);
      }
      if (g.volume) assert.equal(g.volume.length, g.candles.length, c.code);
    }
    const up = LIB.glyphFor(c.code, "bullish").candles.at(-1), down = LIB.glyphFor(c.code, "bearish").candles.at(-1);
    assert.notEqual(up[3] >= up[0], down[3] >= down[0], `${c.code}: nến tín hiệu đổi màu khi lật`);
  }
});

test("Sao VN: chưa setup nào có sao; PA vướng ② (chưa có trang), Kicker vướng ③, không điều kiện nào 'đạt' nhờ đoán", { skip }, () => {
  assert.equal(LIB.VN_STAR_CRITERIA.length, 4);
  assert.deepEqual(Object.keys(LIB.VN_MEASURED), [], "chưa có kết quả đo nào được ghi");
  const sum = LIB.vnStarSummary();
  assert.deepEqual(sum, { star: 0, blocked: 10, waiting: 18 });
  for (const d of LIB.SETUP_LIBRARY) {
    const cs = LIB.vnCriteria(d);
    assert.deepEqual(cs.map((c) => c.id), ["frequency", "recognition", "market", "data"], d.id);
    assert.equal(LIB.hasVnStar(d), false, d.id);
    assert.notEqual(cs[0].status, "pass", `${d.id}: tần suất chỉ đạt khi đã đo`);
    if (d.book.page === null) assert.equal(cs[1].status, "fail", `${d.id}: chưa có trang sách`);
    else assert.equal(cs[1].status, "unmeasured", `${d.id}: chưa duyệt mẫu`);
    if (d.engine === "vsa-uneeb-1") assert.equal(cs[3].status, "unmeasured", `${d.id}: cần nguồn KL khớp lệnh`);
  }
  assert.equal(LIB.vnCriteria(LIB.setupById("nhat.kicker"))[2].status, "fail");
  assert.equal(LIB.vnCriteria(LIB.setupById("pa.exhaustion"))[2].status, "unmeasured");
  assert.match(LIB.vnCriteria(LIB.setupById("darvas.breakdown"))[2].noteVi, /thoát hàng/);
  // Không điểm, không xác suất trong chữ của tiêu chí.
  for (const c of LIB.VN_STAR_CRITERIA) assert.doesNotMatch(`${c.ruleVi} ${c.howVi}`, /xác suất|điểm số|\/99/);
});

test("Dòng nhật ký mang mã đúng chiều và cờ sao", { skip }, () => {
  const bars = FIX.paParityBars(7);
  const res = PA.analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars.at(-1).date, isIndex: false, limitPct: 0.07 });
  const hits = LIB.scanSetupLibrary({ bars, priceAction: res });
  assert.ok(hits.length > 0);
  for (const h of hits) {
    assert.equal(h.code, LIB.setupCode(h.setupId, h.direction), h.key);
    assert.ok(h.code.endsWith(h.direction === "bullish" ? "↑" : "↓"), h.key);
    assert.equal(h.vnStar, false, h.key);
  }
});
