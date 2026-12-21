// RISK-r1 G0 (docs/quant-models/01_PREREG_RISK-r1.md): khoá băm prereg. Đổi luật -> băm đổi -> phải viết RISK-r2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIGS, FEATURES, HAR_FEATURES, PREREG, RISK, RISK_PREREG_HASH, WALK } from "../src/market/quant/riskDefs.js";

const deepFrozen = (o) => Object.isFrozen(o) && Object.values(o).every((v) => (v && typeof v === "object" ? deepFrozen(v) : true));

test("khoá băm prereg RISK-r1", () => {
  assert.equal(RISK_PREREG_HASH, "61b68f79fa5753a6");
});

test("băm không đổi khi nạp lại mô-đun (không phụ thuộc thời điểm, máy hay thứ tự nạp)", async () => {
  const again = await import(`../src/market/quant/riskDefs.js?reload=${Date.now()}`);
  assert.equal(again.RISK_PREREG_HASH, RISK_PREREG_HASH);
});

test("hằng số prereg không sửa được lúc chạy", () => {
  for (const o of [RISK, FEATURES, HAR_FEATURES, CONFIGS, WALK, PREREG]) assert.ok(deepFrozen(o));
  assert.throws(() => { "use strict"; RISK.horizon = 10; });
});

test("số cấu hình = nTrials ≤ 12, mỗi mục tiêu có mốc và ứng viên, cổng V1 so với đủ ba mốc", () => {
  assert.equal(CONFIGS.length, PREREG.nTrials);
  assert.ok(CONFIGS.length <= 12);
  assert.equal(new Set(CONFIGS.map((c) => c.id)).size, CONFIGS.length);
  for (const t of ["V", "D"]) {
    assert.ok(CONFIGS.some((c) => c.target === t && c.role === "benchmark"));
    assert.ok(CONFIGS.some((c) => c.target === t && c.role === "candidate"));
  }
  assert.deepEqual([...PREREG.gates.V1.beat].sort(), CONFIGS.filter((c) => c.target === "V" && c.role === "benchmark").map((c) => c.id).sort());
  assert.deepEqual(HAR_FEATURES, FEATURES.slice(0, 3));
  assert.ok(PREREG.phases.dev.lastOutcome < PREREG.phases.oos.from);
  assert.equal(WALK.purge, RISK.horizon);
});
