import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeMapDoc } from "../src/market/watchlists/userElliottMap.js";

const root = [2, "IM", 0, 0, 1, "2026-12-30", [[0, 0, 1, 0, 1, "2021-02-03", []], [1, "ZZ", 0, 1, -1, "2026-12-30", []]]];
const snap = { id: "FPT|e52|IM|2020-01-01", at: "2026-12-31", degree: "primary", level: 4, start: "2020-01-01", root };

test("EW-56: ảnh chụp cách đếm đang ghim được lưu nguyên vẹn, trường lạ bị bỏ", () => {
  const d = sanitizeMapDoc({ pins: [snap.id], projections: [], snap: { ...snap, la: 1 } });
  assert.deepEqual(d.snap, snap);
});
test("EW-56: không có ảnh chụp thì tài liệu y như trước", () => {
  assert.deepEqual(Object.keys(sanitizeMapDoc({ pins: [], projections: [] })), ["schemaVersion", "pins", "projections"]);
  assert.equal("snap" in sanitizeMapDoc({ pins: [], projections: [], snap: null }), false);
});
test("EW-56: cây hỏng bị từ chối, không lưu", () => {
  const bad = [{ ...snap, degree: "x" }, { ...snap, start: "hôm qua" }, { ...snap, level: 99 }, { ...snap, root: [9, 0, 1, 0, 1, "2021-01-01", []] }, { ...snap, root: [2, "<script>", 1, 0, 1, "2021-01-01", []] }, { ...snap, root: [2, "IM", 1, 0, 1, "2021-01-01", Array(6).fill([0, 0, 1, 0, 1, "2021-01-01", []])] }];
  for (const s of bad) assert.throws(() => sanitizeMapDoc({ pins: [], projections: [], snap: s }), /không hợp lệ/);
  let deep = [0, 0, 1, 0, 1, "2021-01-01", []];
  for (let i = 0; i < 12; i++) deep = [2, "IM", 1, 0, 1, "2021-01-01", [deep]];
  assert.throws(() => sanitizeMapDoc({ pins: [], projections: [], snap: { ...snap, root: deep } }), /không hợp lệ/);
});
