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

test("FEATURE_CYCLE3D_SCHOOLS: chỉ nhận tên trường phái hợp lệ, bỏ trùng, báo tên lạ; ngưỡng cảnh báo mặc định khi giá trị sai", async () => {
  const { readCycle3dOps } = await import("../src/market/featureFlags.js");
  assert.deepEqual(readCycle3dOps({}), { schools: undefined, ignored: [], warnMs: 60_000, warnHeapMb: 350 });
  const o = readCycle3dOps({ FEATURE_CYCLE3D_SCHOOLS: "weinstein, cong0;cong0 elliot", CYCLE3D_WARN_MS: "90000", CYCLE3D_WARN_HEAP_MB: "-5" });
  assert.deepEqual(o.schools, ["weinstein", "cong0"]);
  assert.deepEqual(o.ignored, ["elliot"]);
  assert.equal(o.warnMs, 90_000);
  assert.equal(o.warnHeapMb, 350);
  assert.equal(readCycle3dOps({ FEATURE_CYCLE3D_SCHOOLS: "abc" }).schools, undefined);
});
