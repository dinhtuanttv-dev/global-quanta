// Phản hồi Đúng / Sai cho câu bậc D (T-110, FEATURE_BRAIN_FEEDBACK): đọc bản Gateway đã giữ, chỉ người hỏi là chủ dự án,
// lưu ở _state (không đồng bộ lên repo), câu có nguồn Nhật ký không lưu chữ; xuất dòng hợp lệ cho bộ đánh giá. Tắt → route 404.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { createHarvest } from "../src/market/brain/harvest.js";
import { createFeedback, evalLine, groupOf, FEEDBACK_FILE } from "../src/market/brain/feedback.js";
import { createBrainFeedbackRouter } from "../src/routes/brainFeedback.js";
import { parseEvalSet } from "../src/market/brain/evalAssistant.js";

const ANSWER = { text: "Theo sách Wyckoff VSA, trang 41, có 5 pha [1].", model: "claude-test", provider: "claude", noData: false,
  sources: [{ n: 1, kind: "note", path: "85-Kien-thuc/Wyckoff VSA/Spring.md", heading: "Định nghĩa (trang 41)", page: 41, labelVi: "Wyckoff VSA, trang 41" }, { n: 2, kind: "tab", tool: "ta_summary", tab: "phan-tich-ky-thuat", labelVi: "Tab Kỹ thuật" }] };
const JOURNAL = { ...ANSWER, text: "Nhật ký của bạn lãi 4.499.607 đồng [1].", sources: [{ n: 1, kind: "tab", tool: "journal_stats", tab: "quyet-dinh", labelVi: "Tab Quyết định · journal_stats" }] };

function mk({ on = true } = {}) {
  const vault = createVault();
  const h = createHarvest({ getVault: () => vault, enabled: () => true, now: () => Date.parse("2026-12-21T03:00:00Z") });
  const f = createFeedback({ getVault: () => vault, getAnswer: (id) => h.get(id), enabled: () => on, now: () => Date.parse("2026-12-21T03:05:00Z") });
  return { vault, h, f };
}

test("record: đúng người lưu Đúng / Sai (ghi đè), người khác 403, phán quyết lạ 400, câu cũ 410, tắt → off", async () => {
  const { vault, h, f } = mk();
  const id = h.remember({ userId: "u1", question: "Pha tích luỹ có mấy pha?", answer: ANSWER });
  assert.deepEqual(await f.record({ userId: "u2", answerId: id, verdict: "dung" }), { ok: false, error: "forbidden" });
  assert.deepEqual(await f.record({ userId: "u1", answerId: id, verdict: "tot" }), { ok: false, error: "bad-verdict" });
  assert.deepEqual(await f.record({ userId: "u1", answerId: "x", verdict: "dung" }), { ok: false, error: "gone" });
  assert.deepEqual(await f.record({ userId: "u1", answerId: id, verdict: "dung" }), { ok: true, verdict: "dung", count: 1 });
  assert.deepEqual(await f.record({ userId: "u1", answerId: id, verdict: "sai", note: "  thiếu pha E ".padEnd(400, ".") }), { ok: true, verdict: "sai", count: 1 }, "cùng câu → ghi đè");
  const doc = await vault.readJson(FEEDBACK_FILE);
  assert.equal(doc.items.length, 1); assert.equal(doc.items[0].verdict, "sai"); assert.equal(doc.items[0].note.length, 300);
  assert.equal(doc.items[0].text, ANSWER.text);
  assert.ok(!(await vault.list("")).some((p) => p.includes("feedback")), "_state không nằm trong cây ghi chú đồng bộ");
  assert.deepEqual(await mk({ on: false }).f.record({ userId: "u1", answerId: id, verdict: "dung" }), { ok: false, error: "off" });
});

test("Câu có nguồn Nhật ký: lưu phán quyết và tên nguồn, KHÔNG lưu chữ trả lời; tổng hợp không kèm chữ", async () => {
  const { vault, h, f } = mk();
  const id = h.remember({ userId: "u1", question: "Nhật ký lãi bao nhiêu?", answer: JOURNAL });
  await f.record({ userId: "u1", answerId: id, verdict: "dung" });
  const it = (await vault.readJson(FEEDBACK_FILE)).items[0];
  assert.equal(it.text, null); assert.equal(it.journal, true); assert.equal(it.sources[0].tool, "journal_stats");
  assert.ok(!JSON.stringify(await vault.readJson(FEEDBACK_FILE)).includes("4.499.607"));
  const s = await f.summary();
  assert.equal(s.total, 1); assert.equal(s.dung, 1); assert.ok(!("text" in s.latest[0]));
});

test("Lưu Thu hoạch rồi vẫn đánh dấu được (bản giữ không bị xoá)", async () => {
  const { h, f } = mk();
  const id = h.remember({ userId: "u1", question: "Pha?", answer: ANSWER });
  assert.equal((await h.save({ userId: "u1", answerId: id })).ok, true);
  assert.equal((await f.record({ userId: "u1", answerId: id, verdict: "dung" })).ok, true);
  assert.deepEqual(await h.save({ userId: "u1", answerId: id }), { ok: false, error: "gone" }, "vẫn chỉ lưu một lần");
});

test("Xuất cho bộ đánh giá: câu Đúng là dòng hợp lệ (must_cite, must_section), câu Sai là chú thích; parseEvalSet nhận cả tệp", async () => {
  const { h, f } = mk();
  await f.record({ userId: "u1", answerId: h.remember({ userId: "u1", question: "Pha tích luỹ có mấy pha?", answer: ANSWER }), verdict: "dung" });
  await f.record({ userId: "u1", answerId: h.remember({ userId: "u1", question: "Spring là gì?", answer: ANSWER }), verdict: "sai", note: "nhầm với upthrust" });
  const out = await f.exportEval();
  const items = parseEvalSet(out);
  assert.equal(items.length, 1);
  assert.equal(items[0].group, "tu-sach"); assert.deepEqual(items[0].must_cite, ["85-Kien-thuc/Wyckoff VSA/Spring.md", "tool:ta_summary"]); assert.deepEqual(items[0].must_section, ["Trang 41"]);
  assert.match(out, /\/\/ SAI ph-[0-9a-f-]{8} \(2026-12-21\): Spring là gì\? — ghi chú: nhầm với upthrust/);
  assert.equal(groupOf(JOURNAL.sources), "nhat-ky"); assert.equal(groupOf([{ kind: "note", path: "60-Tai-lieu/x.md" }]), "tai-lieu"); assert.equal(groupOf([]), "lich-su");
  assert.match(evalLine({ id: "abcdef12-0000", verdict: "dung", at: "2026-12-21T00:00:00Z", question: "q?  x", sources: [] }), /"id":"ph-abcdef12"/);
});

async function serve(router) {
  const app = express(); app.use("/f", router);
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}/f`;
  return { srv, call: async (method, path, { token, body } = {}) => { const r = await fetch(`${base}${path}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, text: await r.text() }; } };
}

test("Route /api/brain/feedback: tắt 404; 401; 403; ghi 201; tổng hợp; xuất text/plain", async () => {
  const { h, f } = mk();
  let flag = false;
  const verifyUser = async (hd) => ({ "Bearer o": "owner", "Bearer x": "other" })[hd] ?? null;
  const { srv, call } = await serve(createBrainFeedbackRouter({ getFeedback: () => f, verifyUser, getFeatures: () => ({ brainFeedback: flag }), owners: () => ["owner"] }));
  try {
    assert.equal((await call("POST", "/", { token: "o", body: {} })).status, 404);
    flag = true;
    assert.equal((await call("GET", "/")).status, 401);
    assert.equal((await call("GET", "/", { token: "x" })).status, 403);
    const id = h.remember({ userId: "owner", question: "Pha?", answer: ANSWER });
    assert.equal((await call("POST", "/", { token: "o", body: { answerId: id, verdict: "dung" } })).status, 201);
    assert.equal((await call("POST", "/", { token: "o", body: { answerId: id, verdict: "?" } })).status, 400);
    assert.equal((await call("POST", "/", { token: "o", body: { answerId: "cu", verdict: "dung" } })).status, 410);
    assert.equal(JSON.parse((await call("GET", "/", { token: "o" })).text).dung, 1);
    assert.match((await call("GET", "/export", { token: "o" })).text, /"group":"tu-sach"/);
  } finally { srv.close(); }
});
