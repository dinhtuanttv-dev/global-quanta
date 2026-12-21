// Chế độ học (T-135, phương án C PR C6, FEATURE_BRAIN_STUDY): trắc nghiệm từ thẻ đã duyệt (không lộ đáp án, câu nhiễu từ thẻ khác,
// che tên khái niệm), chấm kèm trang đọc lại; hộp Leitner 1 / 2 / 4 / 8 / 16 ngày; thẻ chờ duyệt không dùng.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { cardMarkdown } from "../src/market/brain/scholar.js";
import { createStudy, buildQuiz, nextBox, seeded, STUDY_STATE } from "../src/market/brain/study.js";
import { createBrainStudyRouter } from "../src/routes/brainStudy.js";

const A = { id: "aaaaaaaaaaaaaaaa", title: "Wyckoff VSA" }, B = { id: "bbbbbbbbbbbbbbbb", title: "Elliott" };
const CARDS = [["Spring", "Spring phá đáy vùng tích lũy rồi quay lại", [41], A], ["Upthrust", "Upthrust vượt đỉnh rồi rơi lại", [60], A], ["No Supply", "Nến VSA hẹp, khối lượng thấp khi giá giảm", [77], A],
  ["Test", "Kiểm lại đáy với khối lượng thấp hơn", [42], A], ["Sóng 3", "Sóng 3 thường dài nhất trong ba sóng đẩy", [12], B]];
async function setup(now = () => Date.parse("2026-12-21T09:00:00+07:00")) {
  const vault = createVault();
  for (const [concept, statement, pages, doc] of CARDS) await vault.write(`${BRAIN_ROOT}/85-Kien-thuc/${doc.title}/${concept}.md`, cardMarkdown({ card: { concept, kind: "dinh-nghia", statement, pages, conditions: null }, doc, status: "da-duyet", createdAt: "2026-12-01T00:00:00Z", approvedAt: "2026-12-02T00:00:00Z" }));
  await vault.write(`${BRAIN_ROOT}/85-Kien-thuc/_cho-duyet/Wyckoff VSA/Shakeout.md`, cardMarkdown({ card: { concept: "Shakeout", kind: "dinh-nghia", statement: "rũ bỏ", pages: [50], conditions: null }, doc: A, createdAt: "2026-12-01T00:00:00Z" }));
  return { vault, S: createStudy({ enabled: () => true, getVault: () => vault, now, rnd: seeded("t") }) };
}

test("buildQuiz: 4 lựa chọn, đúng một đáp án, câu nhiễu ưu tiên cùng sách, che tên khái niệm, theo chủ đề", () => {
  const cards = CARDS.map(([concept, statement, pages, doc]) => ({ rel: `85-Kien-thuc/${doc.title}/${concept}.md`, concept, statement, pages, doc }));
  const q = buildQuiz(cards, { topic: "wyckoff", n: 5, rnd: seeded("x") });
  assert.equal(q.length, 4, "chỉ thẻ sách Wyckoff VSA");
  for (const x of q) { assert.equal(x.options.length, 4); assert.ok(x.answer >= 0 && x.answer < 4); assert.doesNotMatch(x.options[x.answer], new RegExp(x.q.match(/“(.+)”/)[1], "i")); }
  const sp = q.find((x) => x.q.includes("Spring"));
  assert.equal(sp.options[sp.answer], "… phá đáy vùng tích lũy rồi quay lại");
  assert.equal(sp.options.includes("Sóng 3 thường dài nhất trong ba sóng đẩy".replace("Sóng 3", "…")), false, "đủ câu nhiễu cùng sách");
  assert.deepEqual(buildQuiz(cards.slice(0, 3), { n: 5 }), [], "dưới 4 thẻ thì không đủ câu nhiễu");
});

test("nextBox: đúng lên hộp, sai về hộp 1, hạn ôn 1 / 2 / 4 / 8 / 16 ngày", () => {
  const t = Date.parse("2026-12-21T02:00:00Z");
  let b = nextBox(null, true, t); assert.deepEqual([b.box, b.due], [1, "2026-12-22"]);
  b = nextBox(b, true, t); assert.deepEqual([b.box, b.due], [2, "2026-12-23"]);
  for (let i = 0; i < 5; i++) b = nextBox(b, true, t);
  assert.deepEqual([b.box, b.due], [5, "2027-01-06"]);
  b = nextBox(b, false, t); assert.deepEqual([b.box, b.due, b.wrong], [1, "2026-12-22", 1]);
});

test("Bài kiểm tra: không lộ đáp án; chấm, câu sai kèm sách + trang; chấm một lần; cập nhật hộp; thẻ chờ duyệt không dùng", async () => {
  const { S, vault } = await setup();
  const q = await S.quiz("u1", { topic: "", n: 5 });
  assert.equal(q.ok, true); assert.equal(q.questions.length, 5);
  assert.equal(JSON.stringify(q).includes("answer"), false, "không gửi đáp án");
  assert.equal(JSON.stringify(q).includes("Shakeout"), false);
  const saved = (await vault.readJson(STUDY_STATE)).users.u1.quizzes[q.id].items;
  const answers = saved.map((it, i) => (i === 0 ? (it.answer + 1) % 4 : it.answer));
  const r = await S.answer("u1", q.id, answers);
  assert.deepEqual([r.score, r.total], [4, 5]);
  assert.equal(r.reread.length, 1); assert.ok(r.reread[0].book && r.reread[0].pages.length);
  assert.equal((await S.answer("u1", q.id, answers)).error, "done");
  assert.equal((await S.answer("u2", q.id, answers)).error, "not-found", "bài của người khác");
  const s = await S.stats("u1");
  assert.deepEqual([s.cards, s.byBox[0]], [5, 5]);
  assert.equal((await S.quiz("u1", { topic: "không có chủ đề này" })).error, "few");
});

test("Thẻ ôn: thẻ chưa học tính là đến hạn; nhớ → hẹn sau; quên → mai; route tắt 404 / chủ dự án", async () => {
  let t = Date.parse("2026-12-21T09:00:00+07:00");
  const { S } = await setup(() => t);
  const d0 = await S.due("u1");
  assert.deepEqual([d0.due, d0.unseen, d0.cards.length], [0, 5, 5]);
  const rel = d0.cards[0].rel;
  assert.equal((await S.review("u1", rel, true)).due, "2026-12-22");
  assert.equal((await S.review("u1", "85-Kien-thuc/_cho-duyet/Wyckoff VSA/Shakeout.md", true)).error, "not-found");
  t += 864e5;
  const d1 = await S.due("u1");
  assert.equal(d1.due, 1); assert.equal(d1.cards[0].rel, rel, "thẻ đến hạn xếp trước thẻ mới");

  let on = false;
  const app = express();
  app.use("/s", createBrainStudyRouter({ getStudy: () => S, verifyUser: async (h) => (h === "Bearer a" ? "u1" : h === "Bearer b" ? "u9" : null), getFeatures: () => ({ brainStudy: on }), owners: () => ["u1"] }));
  app.use((req, res) => res.status(404).json({}));
  const srv = app.listen(0), base = `http://127.0.0.1:${srv.address().port}/s`;
  const call = (p, { auth = "Bearer a", body } = {}) => fetch(base + p, { method: body ? "POST" : "GET", headers: { authorization: auth, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await call("/stats")).status, 404);
    on = true;
    assert.equal((await call("/stats", { auth: "Bearer b" })).status, 403);
    const q = await (await call("/quiz", { body: { topic: "wyckoff", n: 2 } })).json();
    assert.equal(q.questions.length, 2);
    assert.equal((await call(`/quiz/${q.id}`, { body: { answers: [0, 0] } })).status, 200);
    assert.equal((await call("/quiz", { body: { topic: "xyz" } })).status, 422);
  } finally { srv.close(); }
});
