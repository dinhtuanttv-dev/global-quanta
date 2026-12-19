// T-066 GĐ2: bộ chuyển CAN SLIM / IHS / Base Breakout sang MapItemV1. Mọi mô hình VẪN hiện; nhãn "chưa đối chiếu hình học" + phép kiểm đã đạt (prefix-real).
import test from "node:test";
import assert from "node:assert/strict";
import { buildPatternNotes, fromBaseBreakout, fromCamslim, fromIhs, fromSepa } from "../src/market/strategies/patternNotes.js";
import { prepareIhs, scanIhs } from "../src/market/strategies/ihsV1.js";
import { NOTE_MAP_SOURCES, noteModelToMapItem, toNoteMapItems, validatePIT } from "../src/market/strategies/pring/mapItem.js";

const camslimRow = {
  ticker: "NAB", status: "SETUP", metrics: { score: 80 },
  pattern: { status: "SETUP", leftLipDate: "2025-08-25", cupLowDate: "2026-03-20", rightLipDate: "2026-11-16", handleLowDate: "2026-11-18",
    leftLip: 14416.67, cupLow: 10083.33, rightLip: 13200, handleLow: 12350, pivot: 13250, depthPct: 30.06, handleDepthPct: 6.44, cupBars: 305, handleBars: 7, uShape: true, handleVolDry: false, belowPivotPct: 4.9 },
  plan: { entry: 12600, stop: 12222, target: 15120, riskPct: 3, rr: 6.67, buyZoneTop: 13912.5 },
};
const baseRow = { ticker: "NAB", status: "BREAKOUT", date: "2026-11-27", base: { fromDate: "2026-11-12", toDate: "2026-11-26", high: 13300, low: 12900 }, checks: { tightBase: true, breakout: true },
  plan: { entry: 13350, stop: 12600, target: 14850, rr: 2 }, metrics: { pivot: 13300, score: 70 } };
const path = (start, legs) => { const out = [start]; for (const [to, n] of legs) { const from = out.at(-1); for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n); } return out; };
const day = (i) => new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function ihsRow() {
  const closes = [...path(40, [[40, 150], [100, 150], [88, 15], [100, 15], [80, 20], [100, 20], [88, 15], [100, 12]]), 103.5];
  const S = prepareIhs(closes.map((c, i) => { const p = i ? closes[i - 1] : c; return { date: day(i), open: p, high: Math.max(c, p) * 1.003, low: Math.min(c, p) * 0.997, close: c, volume: 1e6 }; }));
  const r = scanIhs(S, S.n - 1); assert.ok(r, "chuỗi tổng hợp phải ra IHS");
  return { ticker: "AAA", status: r.status, date: S.date[S.n - 1], kind: r.ihs.kind, ihs: r.ihs };
}
const stamp = (m, asOf) => ({ ...m, asOf, priceBasis: "ADJUSTED_CUMULATIVE", stale: false });

test("CAN SLIM: cốc -> MapItemV1 hợp lệ; đang hình thành, tạm, không có luật xác nhận, nhãn chưa đối chiếu + prefix-real", () => {
  const m = stamp(fromCamslim(camslimRow, "Mô tả, chưa kiểm định"), "2026-11-18");
  const it = noteModelToMapItem(m);
  assert.deepEqual(validatePIT(it), []);
  assert.equal(it.source, "camslim"); assert.equal(it.status, "forming"); assert.equal(it.stability, "provisional"); assert.equal(it.confirmation, "none"); assert.equal(it.confirmedAt, null);
  assert.equal(it.knownAt, "2026-11-18"); assert.equal(it.anchorAt, "2025-08-25"); assert.equal(it.direction, "up");
  assert.equal(it.evidence.level, "unverified"); assert.deepEqual(it.evidence.passed, ["prefix-real"]); assert.equal(it.evidence.filterLabel, "Mô tả, chưa kiểm định");
  assert.equal(it.levels.trigger, 13250); assert.equal(it.levels.stop, 12222); assert.deepEqual(it.levels.targets, [15120]);
  assert.ok(it.geometry.points.length >= 4 && it.geometry.zones.length === 1 && it.geometry.zones[0].to === null);
});
test("IHS: vai đầu vai ngược -> hợp lệ, đường cổ + các điểm; cổ × 1,03 là mức phá vỡ; mô tả vĩnh viễn", () => {
  const row = ihsRow(), m = stamp(fromIhs(row, "Mô tả (IHS-r1 KHÔNG ĐẠT)"), row.date);
  const it = noteModelToMapItem(m);
  assert.deepEqual(validatePIT(it), []);
  assert.equal(it.source, "ihs"); assert.equal(it.family, "Tech Charts");
  assert.equal(it.evidence.level, it.status === "breakout" ? "engine-match" : "unverified"); // bộ đối chiếu hình học chỉ phủ trạng thái đã phá vỡ
  assert.ok(it.geometry.lines.some((l) => l.name === "Đường cổ")); assert.ok(it.levels.trigger > 0);
  assert.equal(it.status, ({ FORMING: "forming", SETUP: "forming", WEAK_BREAKOUT: "forming" })[row.status] ?? "breakout");
});
test("Base Breakout: phá vỡ -> status breakout, hộp nền là vùng; luôn tạm (hộp lăn theo t); không có xác nhận hai nến", () => {
  const m = stamp(fromBaseBreakout(baseRow, null), "2026-11-27");
  const it = noteModelToMapItem(m);
  assert.deepEqual(validatePIT(it), []);
  assert.equal(it.status, "breakout"); assert.equal(it.stability, "provisional"); assert.equal(it.confirmedAt, null);
  assert.equal(it.geometry.zones[0].low, 12900); assert.equal(it.levels.trigger, 13300);
  assert.equal(it.evidence.filterLabel, null);
  assert.equal(it.evidence.level, "engine-match", "hộp nền đã phá vỡ: đã qua bộ đối chiếu hình học"); assert.deepEqual(it.evidence.passed, ["synthetic", "prefix", "prefix-real"]);
  assert.equal(noteModelToMapItem({ ...m, status: "SETUP" }).evidence.level, "unverified", "đang hình thành thì chưa đối chiếu");
});
test("độ phủ đối chiếu hình học: CAN SLIM bậc mở rộng, SEPA nền phẳng, đang hình thành -> chưa đối chiếu; VCP đã phá vỡ -> khớp engine", () => {
  const cup = stamp(fromCamslim(camslimRow, null), "2026-11-18");
  assert.equal(noteModelToMapItem({ ...cup, status: "BREAKOUT", cup: { tier: "oneil" } }).evidence.level, "engine-match");
  assert.equal(noteModelToMapItem({ ...cup, status: "BREAKOUT", cup: { tier: "extended" } }).evidence.level, "unverified");
  const vcp = stamp(fromSepa(sepaRow, null), "2026-11-27");
  assert.equal(noteModelToMapItem({ ...vcp, status: "BREAKOUT" }).evidence.level, "engine-match");
  assert.equal(noteModelToMapItem(vcp).evidence.level, "unverified");
  assert.equal(noteModelToMapItem({ ...vcp, status: "BREAKOUT", template: "FLAT_BASE" }).evidence.level, "unverified");
});
test("trạng thái: BREAKOUT/POST_BREAKOUT/EXTENDED -> breakout; TARGET -> target; FAILED/EXPIRED -> failed; lạ -> forming", () => {
  const base = stamp(fromBaseBreakout(baseRow, null), "2026-11-27");
  for (const [s, want] of [["BREAKOUT", "breakout"], ["POST_BREAKOUT", "breakout"], ["EXTENDED", "breakout"], ["TARGET", "target"], ["FAILED", "failed"], ["EXPIRED", "failed"], ["SETUP", "forming"], ["XYZ", "forming"]]) {
    const it = noteModelToMapItem({ ...base, status: s });
    assert.equal(it.status, want, s); assert.deepEqual(validatePIT(it), [], s);
  }
});
test("dữ liệu cũ (stale) được ghi; thiếu asOf dùng asOf của Gateway", () => {
  const m = fromCamslim(camslimRow, null);
  const it = noteModelToMapItem({ ...m, stale: true, asOf: "2026-11-18" }, { asOf: "2026-12-18" });
  assert.equal(it.series.stale, true); assert.equal(it.knownAt, "2026-11-18");
  assert.equal(noteModelToMapItem(m, { asOf: "2026-12-18" }).knownAt, "2026-12-18");
});
const sepaRow = {
  ticker: "VIC", list: "CẢNH BÁO MUA", plan: { target2r: 290000, target3r: 310000, entry: 252000, stop: 235000, stopPct: 0.067 },
  pattern: { name: "VCP", detected: true, status: "FORMING", pivot: 251000, baseStart: "2026-09-07", baseEnd: "2026-11-27", baseWeeks: 11.6, depth: 0.223, footprint: "12W 22/8 2T", stopRef: 230000, score: 87.5,
    details: { cac_lan_thu_hep_pct: [22.3, 8.4], KL_giam_dan: true, thu_hep_chi_tiet: [{ ngay_dinh: "2026-09-07", dinh: 265000, ngay_day: "2026-10-20", day: 205800 }, { ngay_dinh: "2026-11-16", dinh: 251000, ngay_day: "2026-11-26", day: 230000 }] }, reasonsFailed: [] },
};
test("SEPA: VCP -> hợp lệ; luôn tạm (nhịp thu hẹp cuối chưa xác nhận); nhãn ghi giới hạn 'chỉ mẫu tốt nhất có hình đầy đủ'; nền phẳng đã phá vỡ -> cố định", () => {
  const it = noteModelToMapItem(stamp(fromSepa(sepaRow, "Mô tả, chưa kiểm định"), "2026-11-27"));
  assert.deepEqual(validatePIT(it), []);
  assert.equal(it.source, "sepa"); assert.equal(it.type, "VCP"); assert.equal(it.status, "forming"); assert.equal(it.stability, "provisional");
  assert.equal(it.geometry.lines.length, 2); assert.equal(it.levels.trigger, 251000); assert.equal(it.levels.stop, 235000); assert.deepEqual(it.levels.targets, [290000, 310000]);
  assert.match(it.evidence.note, /Chỉ mẫu tốt nhất của mã có hình đầy đủ/); assert.deepEqual(it.evidence.passed, ["prefix-real"]);
  const flat = { ...sepaRow, pattern: { ...sepaRow.pattern, name: "Nền phẳng", status: "BREAKOUT", details: {}, breakout: { ngay_pha_vo: "2026-11-27", KL_pha_vo_x_TB50: 1.8 } } };
  const f = noteModelToMapItem(stamp(fromSepa(flat, null), "2026-11-27"));
  assert.deepEqual(validatePIT(f), []); assert.equal(f.status, "breakout"); assert.equal(f.stability, "fixed");
  assert.equal(noteModelToMapItem({ ...stamp(fromSepa(flat, null), "2026-11-27"), status: "NEAR_PIVOT" }).status, "forming");
  assert.equal(fromSepa({ ...sepaRow, list: "LOẠI" }, null), null, "mã LOẠI không có mô hình");
});
test("toNoteMapItems: CAN SLIM / IHS / Base / SEPA; Pring và Hợp lưu không lọt vào (Pring có đường riêng, Hợp lưu để sau)", () => {
  const models = [stamp(fromCamslim(camslimRow, null), "2026-11-18"), stamp(fromBaseBreakout(baseRow, null), "2026-11-27"), stamp(fromSepa(sepaRow, null), "2026-11-27"), { id: "patterns:D:x", source: "patterns" }, { id: "convergence:x", source: "convergence" }];
  const items = toNoteMapItems(models, { asOf: "2026-12-18" });
  assert.deepEqual(items.map((i) => i.source), ["camslim", "base-breakout", "sepa"]); assert.deepEqual([...NOTE_MAP_SOURCES], ["camslim", "ihs", "base-breakout", "sepa"]);
  assert.deepEqual(toNoteMapItems(null), []);
  const n = buildPatternNotes("NAB", { docs: { camslim: { evidence: { label: "Mô tả" }, results: [camslimRow] }, "base-breakout": { results: [baseRow] } } });
  assert.deepEqual(toNoteMapItems(n.models, {}).map((i) => i.source), ["camslim", "base-breakout"], "chạy qua buildPatternNotes thật");
});
const MUT = {
  "điểm sau knownAt": (x) => { x.geometry.points[0].date = "2027-01-05"; },
  "vùng kéo sau knownAt": (x) => { x.geometry.zones[0].from = "2027-01-05"; },
  "nguồn không có luật xác nhận nhưng có confirmedAt": (x) => { x.confirmedAt = "2026-11-18"; x.status = "breakout"; },
  "knownAt sau asOf": (x) => { x.knownAt = "2026-12-30"; x.series.asOf = "2026-11-18"; },
  "đang hình thành là fixed": (x) => { x.stability = "fixed"; },
  "thiếu confirmation": (x) => { delete x.confirmation; },
  "status lạ": (x) => { x.status = "unknown"; },
};
test("validatePIT bắt 100% mẫu vi phạm cài sẵn cho nguồn khác", () => {
  for (const [name, mut] of Object.entries(MUT)) {
    const it = structuredClone(noteModelToMapItem(stamp(fromCamslim(camslimRow, null), "2026-11-18"))); mut(it);
    assert.notDeepEqual(validatePIT(it, it.series.asOf), [], `không bắt: ${name}`);
  }
});
