// T-066 PR2: hợp đồng MapItemV1 + validatePIT. Tiêu chí nghiệm thu: bắt 100% mẫu vi phạm cài sẵn; mô hình hai chiều chưa phá vỡ không bao giờ ghi "tiếp diễn".
import test from "node:test";
import assert from "node:assert/strict";
import { toMapItem, toMapItems, validatePIT } from "../src/market/strategies/pring/mapItem.js";
import { ORACLE_COVERAGE } from "../src/market/strategies/pring/oracleCoverage.js";

const ASOF = "2026-12-18";
const FORM = { key: "SYM_TRIANGLE|2026-11-20|2026-12-17|bull", kind: "forming", type: "SYM_TRIANGLE", family: "triangle", label: "Tam giác đối xứng", dir: "bull", role: "continuation", bidirectional: true,
  startDate: "2026-11-20", endDate: "2026-12-17", points: [{ name: "Đỉnh 1", date: "2026-11-20", price: 24000 }, { name: "Đáy 1", date: "2026-12-01", price: 21000 }],
  lines: [{ name: "Biên trên", p0: 24000, p1: 22100, d0: "2026-11-20", d1: "2026-12-17" }], breakout: null, failLevel: null, targets: [24000, 26000, 28000], levelNow: 22100, distancePct: -2.1,
  invalidation: 20500, apexBarsAhead: 5, apexDate: null, curve: null, scenario: { trigger: 22100, target: 24000, invalidation: 20500 } };
const CONF = { key: "DOUBLE_TOP|2026-10-01|2026-11-10|bear", kind: "confirmed", type: "DOUBLE_TOP", family: "double", label: "Đỉnh đôi", dir: "bear", role: "reversal", bidirectional: false,
  startDate: "2026-10-01", endDate: "2026-11-10", points: [{ name: "Đỉnh 1", date: "2026-10-01", price: 24000 }, { name: "Đáy", date: "2026-10-20", price: 22500 }],
  lines: [{ name: "Cổ", p0: 22500, p1: 22500, d0: "2026-10-01", d1: "2026-11-12" }], breakout: { date: "2026-11-12", price: 21000, confirmDate: "2026-11-13" }, failLevel: 22500, targets: [19000, 17000, 15000],
  invalidation: 23500, confirmDate: "2026-11-13", outcome: { kind: "TARGET1", date: "2026-11-28" }, targetsHitAfter: [{ k: 1, date: "2026-11-28" }], apexDate: null, curve: null };

const ctx = { tf: "D", asOf: ASOF };

test("toMapItem: mô hình hai chiều chưa phá vỡ -> hướng và vai trò 'chưa rõ', không bao giờ 'tiếp diễn'", () => {
  const it = toMapItem(FORM, ctx);
  assert.equal(it.direction, "unclear"); assert.equal(it.role, "unclear");
  assert.equal(it.status, "forming"); assert.equal(it.stability, "provisional");
  assert.equal(it.knownAt, ASOF); assert.equal(it.confirmedAt, null);
  assert.deepEqual(it.projected, { apexBarsAhead: 5 });
  assert.deepEqual(validatePIT(it), []);
  // một chiều (không bidirectional) giữ vai trò engine
  const one = toMapItem({ ...FORM, bidirectional: false }, ctx);
  assert.equal(one.direction, "up"); assert.equal(one.role, "continuation");
});

test("toMapItem: đã xác nhận -> knownAt là ngày cuối của kết cục, mốc đúng, nhãn bằng chứng 'chưa đối chiếu' khi họ chưa qua bộ đối chiếu", () => {
  const it = toMapItem(CONF, ctx);
  assert.equal(it.status, "target"); assert.equal(it.stability, "fixed");
  assert.equal(it.confirmedAt, "2026-11-13"); assert.equal(it.knownAt, "2026-11-28"); assert.equal(it.anchorAt, "2026-10-01");
  assert.equal(it.direction, "down"); assert.equal(it.role, "reversal");
  assert.equal(it.evidence.level, "engine-match", "đỉnh đôi khung D đã qua bộ đối chiếu");
  const w = toMapItem(CONF, { tf: "W", asOf: ASOF });
  assert.equal(w.evidence.level, "unverified", "khung tuần chưa có bộ đối chiếu -> chưa đối chiếu, VẪN hiển thị");
  assert.equal(toMapItem({ ...CONF, type: "ROUNDING_TOP" }, ctx).evidence.level, "unverified");
  assert.match(it.evidence.note, /Không phải tín hiệu mua/);
  assert.deepEqual(validatePIT(it), []);
  const failed = toMapItem({ ...CONF, outcome: { kind: "BEAR_FAILED", date: "2026-11-20" }, targetsHitAfter: [] }, ctx);
  assert.equal(failed.status, "failed"); assert.equal(failed.knownAt, "2026-11-20");
});

test("toMapItems: rỗng/thiếu -> []; dùng dataAsOf của geometry khi không truyền asOf", () => {
  assert.deepEqual(toMapItems(null, ctx), []); assert.deepEqual(toMapItems({ patterns: [] }, ctx), []);
  const items = toMapItems({ dataAsOf: ASOF, patterns: [FORM, CONF] }, { tf: "W" });
  assert.equal(items.length, 2); assert.ok(items.every((x) => x.tf === "W" && x.series.asOf === ASOF));
  assert.ok(items.every((x) => validatePIT(x).length === 0));
});

// Mẫu vi phạm cài sẵn: mỗi phép biến đổi PHẢI bị validatePIT bắt (nghiệm thu: 100%).
const MUT = {
  "điểm sau knownAt": (x) => { x.geometry.points[0].date = "2027-01-05"; },
  "đường kéo quá ngày xác nhận (hình bị chụp sau xác nhận)": (x) => { x.geometry.lines[0].d1 = "2026-11-20"; },
  "xác nhận sau knownAt": (x) => { x.confirmedAt = "2026-12-30"; },
  "đã xác nhận nhưng thiếu confirmedAt": (x) => { x.confirmedAt = null; },
  "kết cục sau knownAt": (x) => { x.outcome.date = "2026-12-30"; },
  "✓ mục tiêu sau knownAt": (x) => { x.targetsHit = [{ k: 1, date: "2026-12-30" }]; },
  "knownAt sau asOf": (x) => { x.knownAt = "2026-12-25"; },
  "đường đảo ngày": (x) => { const l = x.geometry.lines[0]; [l.d0, l.d1] = ["2026-11-12", "2026-10-01"]; },
  "ngày sai định dạng": (x) => { x.anchorAt = "01/10/2026"; },
  "thiếu nhãn bằng chứng": (x) => { x.evidence = undefined; },
  "sai phiên bản": (x) => { x.v = 2; },
};
test("validatePIT: bắt 100% mẫu vi phạm cài sẵn (đã xác nhận)", () => {
  for (const [name, mut] of Object.entries(MUT)) {
    const it = structuredClone(toMapItem(CONF, ctx)); mut(it);
    assert.notDeepEqual(validatePIT(it, ASOF), [], `không bắt: ${name}`);
  }
});
const MUT_FORM = {
  "đang hình thành nhưng có confirmedAt": (x) => { x.confirmedAt = "2026-12-10"; },
  "đang hình thành nhưng có kết cục": (x) => { x.outcome = { kind: "TARGET1", date: "2026-12-10" }; },
  "đang hình thành nhưng là fixed": (x) => { x.stability = "fixed"; },
  "hai chiều chưa phá vỡ ghi tiếp diễn": (x) => { x.role = "continuation"; },
  "hướng chưa rõ nhưng gắn vai trò": (x) => { x.role = "reversal"; },
  "điểm sau knownAt": (x) => { x.geometry.points[1].date = "2027-02-01"; },
};
test("validatePIT: bắt 100% mẫu vi phạm cài sẵn (đang hình thành)", () => {
  for (const [name, mut] of Object.entries(MUT_FORM)) {
    const it = structuredClone(toMapItem(FORM, ctx)); mut(it);
    assert.notDeepEqual(validatePIT(it, ASOF), [], `không bắt: ${name}`);
  }
  const it = structuredClone(toMapItem(FORM, ctx)); it.projectedAt = "2026-12-24"; // dự phóng hợp lệ sau knownAt
  assert.deepEqual(validatePIT(it, ASOF), []);
  const bad = structuredClone(toMapItem(CONF, ctx)); bad.projectedAt = "2026-12-24";
  assert.notDeepEqual(validatePIT(bad, ASOF), [], "projectedAt chỉ cho mô hình đang hình thành");
});

test("validatePIT: phép biến đổi hậu tố — thêm nến tương lai không đổi mục đã xác nhận trừ kết cục (mô phỏng bằng shape cùng khoá)", () => {
  const before = toMapItem({ ...CONF, outcome: null, targetsHitAfter: [] }, { tf: "D", asOf: "2026-11-20" });
  const after = toMapItem(CONF, ctx);
  const strip = ({ outcome, targetsHit, knownAt, series, status, ...rest }) => rest;
  assert.deepEqual(strip(after), strip(before), "hình đã xác nhận phải giống hệt");
  assert.deepEqual(validatePIT(before), []); assert.deepEqual(validatePIT(after), []);
  assert.equal(before.knownAt, "2026-11-13"); assert.equal(after.knownAt, "2026-11-28");
});

test("ORACLE_COVERAGE: khoá có dạng TYPE|tf", () => {
  for (const k of ORACLE_COVERAGE) assert.match(k, /^[A-Z_]+\|(D|W)$/);
});
