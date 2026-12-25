// T-235 PR 4: /pattern-notes/:symbol/narrate — câu AI qua kiểm số + cụm cấm như /explain (trước đây trả nguyên văn).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createNarrateState, narrateNotes, narrateSource, NARRATE_LABEL, NARRATE_USER_GAP_MS } from "../src/market/strategies/patternExplain.js";

const model = (id, extra = {}) => ({
  id, source: "pring", sourceLabel: "Pattern Scanner", title: "Tam giác đối xứng", timeframe: "D", status: "FORMING", statusLabel: "Đang hình thành",
  window: { from: "2025-03-03", to: "2025-06-30" }, levels: [{ label: "Phá vỡ", kind: "pivot", price: 21974 }, { label: "Vô hiệu", kind: "invalid", price: 20500 }],
  ratios: [{ label: "Biên độ", value: 12.5, unit: "%" }], checks: [], ...extra,
});
const NOTES = { dataAsOf: "2025-07-04", models: [model("a"), ...Array.from({ length: 6 }, (_, i) => model(`x${i}`, { levels: [{ label: "Phá vỡ", kind: "pivot", price: 30000 + i * 5000 }] }))] };
const FACTS = ["Wyckoff: Tích luỹ (tin cậy 64%)", "Động lượng: RSI 58,2 · MACD hist 0,41 · ADX 24"];
const call = (cau) => { const fn = async () => { fn.n++; return { json: { cau }, modelUsed: "gemini-test" }; }; fn.n = 0; return fn; };
const T0 = Date.parse("2025-07-04T03:00:00Z");
const run = (cau, o = {}) => narrateNotes({ state: o.state ?? createNarrateState(), symbol: "VRE", notes: NOTES, clientFacts: FACTS, userId: "u1", call: o.call ?? call(cau), now: o.now ?? T0 });

test("narrate: giữ câu có số truy được (mức giá mô hình, dữ kiện giao diện), bỏ câu có số bịa và câu khuyến nghị", async () => {
  const { status, body } = await run([
    "Pattern Scanner thấy tam giác đối xứng, mức phá vỡ 21.974 và vô hiệu 20.500.",
    "RSI 58,2 và ADX 24 cho thấy động lượng trung bình.",
    "Giá có thể lên 27.300 trong tháng tới.",
  ]);
  assert.equal(status, 200);
  assert.deepEqual(body.sentences, ["Pattern Scanner thấy tam giác đối xứng, mức phá vỡ 21.974 và vô hiệu 20.500.", "RSI 58,2 và ADX 24 cho thấy động lượng trung bình."]);
  assert.deepEqual(body.dropped, { banned: 0, numbers: 1 });
  assert.equal(body.label, NARRATE_LABEL);
  const r2 = await run(["Nên mua vào quanh 21.974.", "Xác suất tăng cao.", "Biên độ 12,5%."]);
  assert.deepEqual(r2.body.sentences, ["Biên độ 12,5%."]);
  assert.deepEqual(r2.body.dropped, { banned: 2, numbers: 0 });
});

test("narrate: mọi câu bị bỏ -> 502 và không vào bộ đệm", async () => {
  const state = createNarrateState();
  const r = await run(["Mục tiêu 99.999."], { state });
  assert.equal(r.status, 502);
  assert.deepEqual(r.body.dropped, { banned: 0, numbers: 1 });
  assert.equal(state.cache.size, 0);
});

test("narrate: chỉ 6 mô hình đầu (đúng phần đưa vào lời nhắc) là nguồn số", async () => {
  const src = JSON.stringify(narrateSource(NOTES.models, FACTS));
  assert.match(src, /50000/);
  assert.doesNotMatch(src, /55000/);
  const r = await run(["Mức 55.000 là phá vỡ.", "Mức 50.000 là phá vỡ."]);
  assert.deepEqual(r.body.sentences, ["Mức 50.000 là phá vỡ."]);
});

test("narrate: bộ đệm 6 giờ + 1 lượt mới / 20 giây / tài khoản giữ như cũ; sai dạng -> 502", async () => {
  const state = createNarrateState(), c = call(["Biên độ 12,5%."]);
  assert.equal((await run(null, { state, call: c })).status, 200);
  const hit = await run(null, { state, call: c, now: T0 + 1000 });
  assert.equal(hit.body.cached, true);
  assert.equal(c.n, 1);
  const other = await narrateNotes({ state, symbol: "VRE", notes: NOTES, clientFacts: ["khác"], userId: "u1", call: c, now: T0 + NARRATE_USER_GAP_MS - 1 });
  assert.equal(other.status, 429);
  assert.equal((await run({ x: 1 })).status, 502);
  assert.equal((await run([])).status, 502);
});

test("route /narrate dùng narrateNotes (không còn trả nguyên văn câu AI)", () => {
  const src = fs.readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8");
  const i = src.indexOf('router.post("/pattern-notes/:symbol/narrate"');
  const body = src.slice(i, src.indexOf("router.post(", i + 10));
  assert.ok(i > 0);
  assert.match(body, /narrateNotes\(/);
  assert.doesNotMatch(body, /json\?\.cau/);
});
