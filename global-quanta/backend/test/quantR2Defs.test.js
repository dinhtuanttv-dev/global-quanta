// ANOM-r2 / RISK-r2 chỉ là đăng ký (docs/quant-models/14_PREREG_ANOM-r2.md, 04_PREREG_RISK-r2.md): khoá băm, r1 không đổi, tài liệu khớp hằng số.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ANOM2, ANOM2_PREREG, ANOM2_PREREG_HASH } from "../src/market/quant/anom2Defs.js";
import { RISK2, RISK2_PREREG, RISK2_PREREG_HASH } from "../src/market/quant/risk2Defs.js";
import { ANOM_PREREG_HASH } from "../src/market/quant/anomDefs.js";
import { RISK_PREREG_HASH } from "../src/market/quant/riskDefs.js";
import { RANK_PREREG_HASH } from "../src/market/quant/rankDefs.js";

const doc = (f) => fs.readFileSync(fileURLToPath(new URL(`../../docs/quant-models/${f}`, import.meta.url)), "utf8");

test("khoá băm prereg ANOM-r2 và RISK-r2", () => {
  assert.equal(ANOM2_PREREG_HASH, "949d8c25f8ef80b2");
  assert.equal(RISK2_PREREG_HASH, "c689602ccf20f266");
});

test("r2 không đụng băm của r1 (ba prereg cũ giữ nguyên)", () => {
  assert.equal(ANOM_PREREG_HASH, "c0c10699f14b6740");
  assert.equal(RISK_PREREG_HASH, "61b68f79fa5753a6");
  assert.equal(RANK_PREREG_HASH, "5ff0d031d87fbd54");
});

test("hằng số r2 khớp tài liệu prereg (ngưỡng, trần, cổng)", () => {
  const a = doc("14_PREREG_ANOM-r2.md"), r = doc("04_PREREG_RISK-r2.md");
  assert.equal(ANOM2.policy.minScore, 3); assert.equal(ANOM2.policy.capPerDay, 4);
  assert.match(a, /`S2 ≥ 3`/); assert.match(a, /tối đa 4 mã mỗi ngày/);
  assert.ok(!ANOM2.scoreMeasures.includes("gap"), "khoảng trống mở cửa không vào điểm");
  assert.match(a, new RegExp(`≥ \\*\\*${ANOM2_PREREG.phases.forward.minSessions} phiên\\*\\*`));
  assert.match(a, /cận dưới KTC ≥ \*\*1,4\*\*/); assert.equal(ANOM2_PREREG.gates.N1.liftLowerCi, 1.4);
  assert.equal(RISK2.ranker.alertFraction, 0.05); assert.match(r, /top \*\*5 %\*\*/);
  assert.equal(RISK2.ranker.fit, "none", "r2 không huấn luyện (không rò nhãn)");
  assert.equal(RISK2.statement.absoluteProbability, "forbidden");
  assert.equal(RISK2_PREREG.gates.Q1.minLift, 1.5); assert.equal(RISK2_PREREG.gates.Q1.liftLowerCi, 1.3);
  assert.match(r, /≥ \*\*1,5\*\*/); assert.match(r, /≥ \*\*1,3\*\*/);
  // Sửa đổi 22/12: đoạn đánh giá = 125 phiên, ≥ 700 cảnh báo (bản đầu 1.500 không thể đạt về cấu trúc).
  assert.equal(RISK2_PREREG.gates.Q2.segmentSessions, 125); assert.equal(RISK2_PREREG.gates.Q2.minAlertsPerSegment, 700); assert.equal(RISK2_PREREG.gates.Q5.minAlertsPerSegment, 700);
  assert.match(r, /mỗi đoạn 125 phiên liên tiếp/); assert.match(r, /≥ \*\*700\*\* mẫu cảnh báo/);
});

test("tài liệu phải nói thẳng giới hạn (DEV đã bị nhìn, không hứa gấp đôi, OOS khoá)", () => {
  for (const [f, id] of [["14_PREREG_ANOM-r2.md", ANOM2_PREREG], ["04_PREREG_RISK-r2.md", RISK2_PREREG]]) {
    const t = doc(f);
    assert.equal(id.devLooks, 9); assert.match(t, /bị nhìn\*{0,2} \*{0,2}9 lần|bị nhìn 9 lần/);
    assert.match(t, /không ít hơn\*{0,2} \*{0,2}(25|20)/);
    assert.match(t, /Mô tả, chưa kiểm định/); assert.match(t, /KHOÁ/); assert.match(t, /Cấm đổi thước đo/i);
    assert.equal(id.phases.oos.notBefore, "2026-12-24T16:00+07:00");
    assert.equal(id.phases.forward.minSessions, 250);
  }
  assert.match(doc("14_PREREG_ANOM-r2.md"), /hơn 4,8 điểm/); // đối thủ thật là khối lượng, không phải r1
});
