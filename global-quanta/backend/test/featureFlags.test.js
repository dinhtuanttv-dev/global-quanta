// Công tắc tính năng: biến không đặt -> đúng hành vi main (Cổng 0 bật vì đã chạy từ #537, Cycle3D tắt).
import test from "node:test";
import assert from "node:assert/strict";
import { readFeatureFlags, FEATURE_ENV, FEATURE_DEFAULTS } from "../src/market/featureFlags.js";

test("không có biến môi trường -> giữ hành vi main: Cổng 0 bật, Cycle3D tắt", () => {
  assert.deepEqual(readFeatureFlags({}), { cong0: true, cycle3d: false });
  assert.deepEqual(FEATURE_DEFAULTS, { cong0: true, cycle3d: false });
});
test("FEATURE_CONG0: chỉ 0/false/off/no mới tắt; chữ lạ giữ mặc định", () => {
  for (const v of ["0", "false", "OFF", " no "]) assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, false, v);
  for (const v of ["1", "true", "", "2", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, true, String(v));
});
test("FEATURE_CYCLE3D: chỉ 1/true/on/yes mới bật; 0, rỗng, chữ lạ đều tắt", () => {
  for (const v of ["1", "true", "TRUE", " on ", "yes"]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D: v }).cycle3d, true, v);
  for (const v of ["0", "", "false", "off", "no", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D: v }).cycle3d, false, String(v));
  assert.deepEqual(readFeatureFlags({ FEATURE_CYCLE3D: "1", FEATURE_CONG0: "0" }), { cong0: false, cycle3d: true });
});
test("tên biến cố định", () => {
  assert.deepEqual(FEATURE_ENV, { cong0: "FEATURE_CONG0", cycle3d: "FEATURE_CYCLE3D" });
});
