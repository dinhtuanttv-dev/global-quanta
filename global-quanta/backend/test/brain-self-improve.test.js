// Vòng tự cải thiện (T-134, phương án C PR C5, FEATURE_BRAIN_SELF_IMPROVE): câu chấm Sai → câu kiểm hỏi lại hằng tuần (trần do bạn đặt),
// Đúng hai lần liền → đã sửa; câu Sai có ghi chú + thẻ nguồn → AI viết lại thẻ từ trang sách, qua bước kiểm, chờ bạn duyệt rồi mới ghi đè.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { cardMarkdown, parseCard } from "../src/market/brain/scholar.js";
import { FEEDBACK_FILE } from "../src/market/brain/feedback.js";
import { createDocService } from "../src/market/brain/docs/docService.js";
import { createDocStore } from "../src/market/brain/docs/docStore.js";
import { createSelfImprove, IMPROVE_STATE } from "../src/market/brain/selfImprove.js";

const quiet = { warn() {}, info() {}, log() {} };
async function setup({ extract, maxChecks = 10, on = () => true, now = () => Date.parse("2026-12-26T10:30:00+07:00") } = {}) {
  const vault = createVault();
  const docs = createDocService({ store: createDocStore(), getVault: () => vault });
  const pages = Array.from({ length: 5 }, (_, i) => ({ page: 40 + i, text: i === 1 ? "Spring là cú phá đáy vùng tích lũy rồi quay lại trong 3 phiên với khối lượng thấp." : `Trang ${40 + i} nói về Wyckoff.` }));
  const { doc } = await docs.ingestPages({ id: "aaaaaaaaaaaaaaaa", title: "Wyckoff VSA", fileName: "w.pdf", sha256: "a".repeat(64), bytes: 100, pages, totalPages: 50, userId: "u1" });
  const cardRel = "85-Kien-thuc/Wyckoff VSA/Spring.md";
  await vault.write(`${BRAIN_ROOT}/${cardRel}`, cardMarkdown({ card: { concept: "Spring", kind: "dinh-nghia", statement: "Spring là cú phá đỉnh.", pages: [41], conditions: null }, doc: { id: doc.id, title: doc.title }, status: "da-duyet", createdAt: "2026-12-01T00:00:00Z", approvedAt: "2026-12-02T00:00:00Z" }));
  await vault.writeJson(FEEDBACK_FILE, { items: [
    { id: "ans-1-xxxxxxxxxxxx", verdict: "sai", note: "Spring là phá ĐÁY, không phải đỉnh", question: "Spring là gì?", sources: [{ n: 1, kind: "note", path: cardRel }], at: "2026-12-20T00:00:00Z" },
    { id: "ans-2-xxxxxxxxxxxx", verdict: "sai", note: null, question: "HPG hôm nay?", sources: [], at: "2026-12-20T00:00:00Z" },
    { id: "ans-3-xxxxxxxxxxxx", verdict: "dung", question: "ok", sources: [] },
    { id: "ans-4-xxxxxxxxxxxx", verdict: "sai", journal: true, question: "Lệnh của tôi?", sources: [] },
  ] });
  const asked = [];
  const assist = { available: (u) => u === "owner", run: async ({ question }) => { asked.push(question); return { text: `Trả lời mới cho ${question}`, sources: [{ n: 1, labelVi: "Tab" }], model: "m" }; } };
  const changes = [];
  const S = createSelfImprove({ enabled: on, getVault: () => vault, assist, owner: () => "owner", getDocs: () => docs, extract, config: { maxChecks }, now, log: quiet, onChange: (r) => changes.push(r) });
  return { vault, S, asked, cardRel, changes };
}

test("Tắt → không chạy; chạy: câu Sai thành câu kiểm (bỏ câu Nhật ký khi hỏi lại), hỏi lại theo trần; chấm Đúng hai lần liền → đã sửa", async () => {
  const off = await setup({ on: () => false });
  assert.equal(await off.S.run(), null);
  const { S, asked } = await setup({ maxChecks: 1 });
  const r = await S.run();
  assert.deepEqual([r.newChecks, r.asked], [3, 1]);
  assert.equal(asked.length, 1);
  const st = await S.state();
  assert.equal(st.toGrade.length, 1); assert.match(st.toGrade[0].answer, /^Trả lời mới/);
  const id = st.toGrade[0].id;
  assert.deepEqual(await S.grade(id, "dung"), { ok: true, fixed: false });
  await S.run();
  const again = (await S.state()).toGrade;
  assert.equal(again.some((x) => x.id === id), false, "câu lâu chưa hỏi được hỏi trước");
  await S.run();
  assert.equal((await S.grade(id, "dung")).fixed, true, "Đúng hai lần liền");
  assert.equal((await S.grade("khong", "dung")).error, "not-found");
  assert.equal((await S.grade(id, "x")).error, "verdict");
  assert.equal(asked.includes("Lệnh của tôi?"), false, "câu có nguồn Nhật ký không hỏi lại thay bạn");
});

test("Đề xuất sửa thẻ: qua bước kiểm (trang, số), chờ duyệt; Đồng ý ghi đè thẻ; thẻ đổi giữa chừng → không dùng; bản sai số bị bỏ", async () => {
  const good = async ({ text }) => { assert.match(text, /GHI CHÚ CỦA CHỦ DỰ ÁN: Spring là phá ĐÁY/); assert.match(text, /\[Trang 41\]/); return { statement: "Spring là cú phá đáy vùng tích lũy rồi quay lại trong 3 phiên.", pages: [41], reason: "Sửa đỉnh thành đáy." }; };
  const { S, vault, cardRel, changes } = await setup({ extract: good, maxChecks: 0 });
  const r = await S.run();
  assert.equal(r.proposedFixes, 1);
  assert.equal(parseCard(await vault.read(`${BRAIN_ROOT}/${cardRel}`)).statement, "Spring là cú phá đỉnh.", "chưa duyệt thì chưa sửa");
  const [fix] = (await S.state()).fixes;
  assert.equal(fix.oldStatement, "Spring là cú phá đỉnh."); assert.match(fix.newStatement, /phá đáy/);
  assert.deepEqual(await S.decideFix(fix.id, "approved"), { ok: true, status: "approved" });
  const after = parseCard(await vault.read(`${BRAIN_ROOT}/${cardRel}`));
  assert.match(after.statement, /phá đáy/); assert.equal(after.status, "da-duyet"); assert.deepEqual(changes, ["duyệt sửa thẻ kiến thức"]);
  assert.equal((await S.decideFix(fix.id, "approved")).error, "not-found");
  assert.equal((await S.run()).proposedFixes, 0, "mỗi câu Sai đề xuất một lần");

  const badNum = await setup({ extract: async () => ({ statement: "Spring quay lại trong 75% trường hợp.", pages: [41] }), maxChecks: 0 });
  assert.equal((await badNum.S.run()).proposedFixes, 0, "số 75% không có trong trang");
  const stale = await setup({ extract: good, maxChecks: 0 });
  await stale.S.run();
  const f2 = (await stale.S.state()).fixes[0];
  const card = parseCard(await stale.vault.read(`${BRAIN_ROOT}/${stale.cardRel}`));
  await stale.vault.write(`${BRAIN_ROOT}/${stale.cardRel}`, cardMarkdown({ card: { ...card, statement: "Bạn đã tự sửa." }, doc: card.doc, status: "da-duyet", createdAt: card.createdAt, approvedAt: "2026-12-25T00:00:00Z" }));
  assert.equal((await stale.S.decideFix(f2.id, "approved")).error, "stale");
  assert.equal(parseCard(await stale.vault.read(`${BRAIN_ROOT}/${stale.cardRel}`)).statement, "Bạn đã tự sửa.");
});

test("tick: thứ Bảy từ 10:00, một lần mỗi tuần", async () => {
  let t = Date.parse("2026-12-25T10:30:00+07:00");
  const { S, vault } = await setup({ maxChecks: 0, now: () => t });
  assert.equal(await S.tick(), null, "thứ Sáu");
  t = Date.parse("2026-12-26T09:50:00+07:00");
  assert.equal(await S.tick(), null, "trước 10:00");
  t = Date.parse("2026-12-26T10:05:00+07:00");
  assert.equal((await S.tick()).week, "2026-12-21");
  assert.equal(await S.tick(), null);
  assert.equal((await vault.readJson(IMPROVE_STATE)).lastWeek, "2026-12-21");
});
