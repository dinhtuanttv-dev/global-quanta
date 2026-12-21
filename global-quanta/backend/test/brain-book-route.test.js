// T-117 — lỗi production 21/12: "Theo sách Wyckoff VSA, dấu hiệu của giai đoạn tích luỹ" nhận "Tôi không thấy mã VSA trong dữ liệu
// Elite…" (bậc A, Quy tắc trên số liệu): VSA bị coi là mã lạ, và TICKER_UNKNOWN là ý định chốt nên bậc D không được thử.
import test from "node:test";
import assert from "node:assert/strict";
import { answer, extractTicker } from "../src/market/genie/askRouter.js";
import { orchestrate } from "../src/market/brain/orchestrator.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";
const DECISION = { date: "2026-12-19", scores: [{ ticker: "FPT" }, { ticker: "VPL" }], portfolio: [], hl: {} };
const D_OK = { text: "Theo sách Wyckoff VSA, trang 41, vùng tích luỹ có 5 pha [1].", sources: [{ n: 1, kind: "note", id: "brain:60-Tai-lieu/2026/Wyckoff.md", path: "60-Tai-lieu/2026/Wyckoff.md", page: 41, labelVi: "Wyckoff VSA, trang 41" }], model: "gemini-test", provider: "gemini", dropped: 0, noData: false };
const assist = (result, calls = { n: 0 }) => ({ calls, available: (u) => u === OWNER, run: async () => { calls.n++; return result; } });
const Q = "Theo sách Wyckoff VSA, dấu hiệu của giai đoạn tích luỹ";

test("T-117: viết tắt kỹ thuật (VSA, RSI, SOS…) không bị coi là mã lạ; mã thật vẫn nhận ra", () => {
  const known = new Set(["FPT", "VPL"]);
  for (const q of [Q, "RSI dưới 30 nghĩa là gì", "SOS trong Wyckoff là gì", "EPS và ROE của sách nói gì"]) assert.equal(extractTicker(q, known), null, q);
  assert.deepEqual(extractTicker("FPT thế nào", known), { ticker: "FPT", known: true });
  assert.deepEqual(extractTicker("Theo sách VSA, FPT đang ở pha nào?", known), { ticker: "FPT", known: true });
  assert.deepEqual(extractTicker("XYZ thế nào", known), { ticker: "XYZ", known: false });
  assert.notEqual(answer(Q, { decision: DECISION }).intent, "TICKER_UNKNOWN", "trước T-117: TICKER_UNKNOWN (không thấy mã VSA)");
});

test("T-117: câu hỏi theo sách / tài liệu đi bậc D trước, kể cả khi bậc A coi là ý định chốt", async () => {
  const calls = { n: 0 };
  const r = await orchestrate({ question: Q, a: answer(Q, { decision: DECISION }), librarian: null, userId: OWNER, assist: assist(D_OK, calls), log: quiet });
  assert.equal(r.tier, "D", "trước T-117: bậc A trả 'không thấy mã VSA'"); assert.equal(calls.n, 1);
  const q2 = "Theo sách đã tải, thanh khoản thấp nghĩa là gì?";
  const a2 = answer(q2, { decision: DECISION });
  assert.equal(a2.intent, "MARKET");
  assert.equal((await orchestrate({ question: q2, a: a2, librarian: null, userId: OWNER, assist: assist(D_OK), log: quiet })).tier, "D", "trước T-117: MARKET chốt ở bậc A");
  // Mã lạ thật + câu theo sách: bậc D vẫn được thử (nó tự nói chưa có dữ liệu nếu không có).
  const q3 = "Theo tài liệu tải lên, XYZ có rủi ro gì?";
  assert.equal((await orchestrate({ question: q3, a: answer(q3, { decision: DECISION }), librarian: null, userId: OWNER, assist: assist(D_OK), log: quiet })).tier, "D");
});

test("T-117: bậc D tắt / không phải chủ dự án / bậc D hỏng → y như trước", async () => {
  const q = "Theo sách đã tải, thanh khoản thấp nghĩa là gì?";
  const a = answer(q, { decision: DECISION });
  for (const userId of [null, "u-other"]) {
    const calls = { n: 0 };
    assert.deepEqual(await orchestrate({ question: q, a, librarian: null, userId, assist: assist(D_OK, calls), log: quiet }), { ...a, tier: "A" });
    assert.equal(calls.n, 0);
  }
  const calls = { n: 0 };
  assert.deepEqual(await orchestrate({ question: q, a, librarian: null, userId: OWNER, assist: assist(null, calls), log: quiet }), { ...a, tier: "A" });
  assert.equal(calls.n, 1, "bậc D chỉ thử một lần");
  // Câu không nói tới sách: thứ tự cũ (MARKET chốt ở bậc A, không tốn lượt bậc D).
  const m = { n: 0 };
  assert.equal((await orchestrate({ question: "thị trường hôm nay", a: answer("thị trường hôm nay", { decision: DECISION }), librarian: null, userId: OWNER, assist: assist(D_OK, m), log: quiet })).tier, "A");
  assert.equal(m.n, 0);
});
