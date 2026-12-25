// T-237 F1–F3 (rà soát Smart Note 25/12/2026): /narrate không tự mâu thuẫn với bộ lọc cụm cấm; KV rỗng không làm bỏ ghim nhầm;
// fromPring mang cảnh báo / cờ tuần chưa trọn / giá trị tiêu chí; N6 (cờ FEATURE_SN_FIX) xu hướng chính khung tuần = "chưa biết".
import test from "node:test";
import assert from "node:assert/strict";
import { buildPatternNotes, fromPring, narratePrompt, noteFacts, pringCheck } from "../src/market/strategies/patternNotes.js";
import { auditSource, BANNED_EXTRA_RE, vetSentences } from "../src/market/strategies/patternExplain.js";
import { FEATURE_DEFAULTS } from "../src/market/featureFlags.js";

const withEnv = (vars, fn) => {
  const prev = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  try {
    for (const [k, v] of Object.entries(vars)) { if (v == null) delete process.env[k]; else process.env[k] = v; }
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) { if (v == null) delete process.env[k]; else process.env[k] = v; }
  }
};

const base = {
  timeframe: "D", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", familyLabel: "Tam giác", dir: "bull", state: "CONFIRMED", stateLabel: "Đã xác nhận",
  score: 70, startDate: "2026-01-15", endDate: "2026-11-20", points: [], lines: [],
  checks: [
    { key: "touches", label: "Số lần chạm", ok: true, value: 5 },
    { key: "trend", label: "Phá vỡ thuận xu hướng chính", ok: false, value: 0 },
    { key: "barWarn", label: "Không có thanh cạn kiệt", ok: true, value: [] },
  ],
  levelNow: 42_800, breakout: { date: "2026-11-24", price: 44_900, volRatio: 1.8 },
  targets: [61_342.87], plan: { entry: 44_500, stop: 43_160.71, target: 61_342.87, rr: 3.2 },
};
const notesOf = (p) => ({ models: [{ ...fromPring(p, null), asOf: "2026-12-25" }] });

test("F1: cờ LEVELS bật -> dữ kiện + lời nhắc /narrate không chứa cụm bị lọc ('dừng lỗ'); cờ tắt y như cũ", () => {
  withEnv({ FEATURE_TA_BRIEF_LEVELS: "1" }, () => {
    const facts = noteFacts(notesOf(base));
    assert.match(facts[0], /Vô hiệu theo kế hoạch 43\.161/);
    assert.ok(!facts.some((f) => BANNED_EXTRA_RE.test(f)), facts.join("\n"));
    assert.ok(!BANNED_EXTRA_RE.test(narratePrompt("SAB", facts)), "lời nhắc không được dặn AI viết cụm bị lọc");
  });
  withEnv({ FEATURE_TA_BRIEF_LEVELS: null }, () => {
    const facts = noteFacts(notesOf(base));
    assert.match(facts[0], /Dừng lỗ 43\.161/);
    assert.match(narratePrompt("SAB", facts), /pivot \/ dừng lỗ \/ vô hiệu/);
  });
});

test("F2: KV một nguồn đọc ra rỗng -> cảnh báo (ghim chờ, không bỏ nhầm); đủ nguồn -> không cảnh báo", () => {
  const empty = { results: [] };
  const bad = buildPatternNotes("SAB", { docs: { camslim: null, sepa: empty, "base-breakout": empty, convergence: empty } });
  assert.equal(bad.warnings.length, 1);
  assert.match(bad.warnings[0], /CAMSLIM Cup & Handle: chưa đọc được/);
  const ok = buildPatternNotes("SAB", { docs: { camslim: empty, sepa: empty, "base-breakout": empty, convergence: empty } });
  assert.deepEqual(ok.warnings, []);
  assert.deepEqual(buildPatternNotes("SAB", {}).warnings, [], "không có docs (không yêu cầu nguồn) -> như cũ");
});

test("F3: fromPring mang cảnh báo engine, cờ tuần chưa trọn và giá trị số của tiêu chí", () => {
  const m = fromPring({ ...base, timeframe: "W", partialWeek: true, warnings: [{ key: "counterTrend", label: "Phá vỡ ngược xu hướng chính — dễ là phá vỡ giả (ch17)" }] }, null);
  assert.deepEqual(m.warnings, ["Phá vỡ ngược xu hướng chính — dễ là phá vỡ giả (ch17)"]);
  assert.equal(m.partialWeek, true);
  assert.deepEqual(m.checks[0], { label: "Số lần chạm", ok: true, value: 5 });
  assert.equal("value" in m.checks[2], false, "giá trị không phải số -> không gửi");
  const d = fromPring(base, null);
  assert.equal("warnings" in d, false);
  assert.equal("partialWeek" in d, false);
});

test("F3 N6: cờ FEATURE_SN_FIX mặc định tắt; bật -> xu hướng chính khung tuần (giá trị 0) là 'chưa biết', khung ngày giữ nguyên", () => {
  assert.equal(FEATURE_DEFAULTS.snFix, false);
  const trend = base.checks[1];
  withEnv({ FEATURE_SN_FIX: null }, () => {
    assert.equal(pringCheck(trend, "W").ok, false, "cờ tắt: y như main");
  });
  withEnv({ FEATURE_SN_FIX: "1" }, () => {
    const w = pringCheck(trend, "W");
    assert.equal(w.ok, null);
    assert.match(w.label, /khung tuần chưa đủ nến/);
    assert.equal(pringCheck(trend, "D").ok, false, "khung ngày: 0 là 'chưa rõ' thật, giữ nguyên");
    assert.equal(pringCheck({ ...trend, value: -1 }, "W").ok, false, "khung tuần có xu hướng rõ (ngược) -> giữ ✗");
    assert.equal(pringCheck({ ...trend, value: 1, ok: true }, "W").ok, true);
  });
});

test("T-237 F7: cờ SN_FIX siết kiểm giá, cặp nhãn–số và cụm hứa hẹn; cờ tắt giữ như cũ", () => {
  const source = [{ levels: [47_664, 51_489, 61_343], plan: [], checks: [0, 0], title: "Nêm", stops: [47_664] }];
  const sentences = [
    "Mức vô hiệu là 51.489.", // số có thật nhưng sai nhãn
    "Giá đang ở 51.000.", // lệch 1% so với 51.489
    "Khả năng cao giá sẽ đi lên 61.343.",
    "Mức vô hiệu là 47.664, mức xác nhận 51.489.",
  ];
  withEnv({ FEATURE_SN_FIX: null }, () => assert.equal(vetSentences(sentences, source, "AAA").kept.length, 4));
  withEnv({ FEATURE_SN_FIX: "1" }, () => {
    const r = vetSentences(sentences, source, "AAA");
    assert.deepEqual(r.kept, [sentences[3]]);
    assert.deepEqual(r.dropped, { banned: 1, numbers: 2 });
    // Mức tên "Vô hiệu" (loại khác "stop") vẫn là mức vô hiệu hợp lệ.
    const src = auditSource([{ levels: [{ label: "Vô hiệu", kind: "pivot", price: 26_515 }, { label: "Dừng lỗ", kind: "stop", price: 23_308 }] }]);
    assert.equal(vetSentences(["Mức vô hiệu là 26.515."], src, "AAA").kept.length, 1);
  });
});
