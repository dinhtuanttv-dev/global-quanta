// Smart Note × IHS: Gateway gom kết quả bộ lọc Vai đầu vai ngược (KV strategies:ihs) thành thẻ mô hình — chỉ khi bật FEATURE_IHS.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPatternNotes, fromIhs, noteDocIds } from "../src/market/strategies/patternNotes.js";
import { prepareIhs, scanIhs } from "../src/market/strategies/ihsV1.js";

function path(start, legs) {
  const out = [start];
  for (const [to, n] of legs) { const from = out.at(-1); for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n); }
  return out;
}
const day = (i) => new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function series(after = []) {
  const closes = [...path(40, [[40, 150], [100, 150], [88, 15], [100, 15], [80, 20], [100, 20], [88, 15], [100, 12]]), 103.5, ...after];
  return closes.map((c, i) => { const p = i ? closes[i - 1] : c; return { date: day(i), open: p, high: Math.max(c, p) * 1.003, low: Math.min(c, p) * 0.997, close: c, volume: 1e6 }; });
}
function ihsRow(after = []) {
  const S = prepareIhs(series(after));
  const r = scanIhs(S, S.n - 1);
  assert.ok(r, "chuỗi tổng hợp phải ra một mẫu IHS");
  return { ticker: "AAA", status: r.status, date: S.date[S.n - 1], kind: r.ihs.kind, ihs: r.ihs };
}
const doc = (row) => ({ strategy: "ihs", evidence: { label: "Mô tả, chưa kiểm định" }, results: [row] });

test("noteDocIds: tắt FEATURE_IHS -> đúng 4 nguồn như trước; bật -> thêm ihs", () => {
  assert.deepEqual(noteDocIds({ ihs: false }), ["camslim", "base-breakout", "sepa", "convergence"]);
  assert.deepEqual(noteDocIds(undefined), ["camslim", "base-breakout", "sepa", "convergence"]);
  assert.deepEqual(noteDocIds({ ihs: true }), ["camslim", "base-breakout", "sepa", "convergence", "ihs"]);
});

test("fromIhs (phá vỡ): 5 điểm mẫu + phá vỡ, đường cổ, vùng mua, mức phá vỡ / LAST FULL DAY / mục tiêu, kế hoạch, hình học đầy đủ", () => {
  const row = ihsRow();
  assert.equal(row.status, "BREAKOUT");
  const m = fromIhs(row, "Mô tả, chưa kiểm định");
  const g = row.ihs;
  assert.equal(m.id, `ihs:${g.leftShoulder.date}`);
  assert.equal(m.source, "ihs");
  assert.equal(m.sourceLabel, "Vai đầu vai ngược");
  assert.match(m.template, /^IHS_/);
  assert.deepEqual(m.points.map((p) => p.label), ["Vai trái", "Đỉnh cổ", "Đầu", "Đỉnh cổ", "Vai phải", "Phá vỡ"]);
  assert.equal(m.points[2].date, g.head.date);
  assert.equal(m.lines.length, 1);
  assert.equal(m.lines[0].label, "Đường cổ");
  assert.equal(m.lines[0].a.date, g.neckline.from.date);
  assert.equal(m.zones[0].low, g.trigger);
  assert.equal(m.zones[0].high, g.buyZoneTop);
  const kinds = Object.fromEntries(m.levels.map((l) => [l.kind, l.price]));
  assert.equal(kinds.pivot, g.trigger);
  assert.equal(kinds.stop, g.stops.type3);
  assert.equal(kinds.target, g.target);
  assert.equal(m.plan.entry, g.trigger);
  assert.equal(m.plan.stop, g.stops.type3);
  assert.ok(m.plan.rr > 0);
  assert.ok(m.ratios.some((r) => r.label === "Số lần chạm đường cổ" && r.value >= 2 && r.ok === true));
  assert.equal(m.checks.length, g.checklist.length);
  assert.equal(m.ihs, g);
  assert.equal(m.evidence, "Mô tả, chưa kiểm định");
});

test("fromIhs (chưa phá vỡ): không vùng mua, không dừng lỗ / kế hoạch; nhãn 'dự kiến'", () => {
  const row = ihsRow();
  const g = { ...row.ihs, status: "SETUP", statusLabel: "Chờ phá vỡ", breakout: null, stops: null };
  const m = fromIhs({ ...row, status: "SETUP", ihs: g }, null);
  assert.equal(m.zones.length, 0);
  assert.equal(m.plan, null);
  assert.ok(!m.levels.some((l) => l.kind === "stop"));
  assert.match(m.levels.find((l) => l.kind === "pivot").label, /dự kiến/);
  assert.equal(m.levels.find((l) => l.kind === "invalid").price, Math.round(g.rightShoulder.price * 100) / 100);
  assert.ok(!m.points.some((p) => p.label === "Phá vỡ"));
});

test("buildPatternNotes: có docs.ihs -> thẻ IHS + chip nguồn; không có (FEATURE_IHS tắt) -> y như trước", () => {
  const row = ihsRow();
  const on = buildPatternNotes("aaa", { docs: { ihs: doc(row) } });
  assert.equal(on.models.length, 1);
  assert.equal(on.models[0].source, "ihs");
  assert.deepEqual(on.hits, [{ source: "ihs", label: "Vai đầu vai ngược", count: 1 }]);
  const off = buildPatternNotes("aaa", { docs: {} });
  assert.equal(off.models.length, 0);
  assert.deepEqual(off.hits, []);
  // dòng hỏng -> bỏ qua, không làm hỏng tài liệu
  const bad = buildPatternNotes("aaa", { docs: { ihs: doc({ ticker: "AAA", ihs: { leftShoulder: {} } }) } });
  assert.equal(bad.models.length, 0);
});
