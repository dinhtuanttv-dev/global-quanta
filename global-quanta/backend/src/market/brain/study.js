// Bộ não AI Thần đèn — chế độ học (T-135, phương án C PR C6, FEATURE_BRAIN_STUDY).
// Từ thẻ kiến thức ĐÃ DUYỆT (85-Kien-thuc, không đọc _cho-duyet):
//   - Bài kiểm tra: "Kiểm tra tôi 5 câu về VSA" → 5 câu trắc nghiệm 4 lựa chọn: "Câu nào đúng với “Spring”?" — một đáp án là câu của thẻ,
//     ba câu nhiễu là câu của thẻ khác (ưu tiên cùng sách). Chấm ngay, câu sai kèm sách và trang cần đọc lại. Không gọi mô hình, không tốn phí.
//   - Thẻ ôn theo lịch (hộp Leitner): đúng thì lên hộp, sai về hộp 1; hộp 1–5 ôn lại sau 1, 2, 4, 8, 16 ngày. "Hôm nay cần ôn" = thẻ đến hạn.
// Tiến độ học lưu theo người ở _state/study.json (không đồng bộ). Công tắc tắt (mặc định): route 404.
import crypto from "node:crypto";
import { BRAIN_ROOT } from "./md.js";
import { fold } from "./librarian.js";
import { KNOWLEDGE_DIR, PENDING_DIR, parseCard } from "./scholar.js";

export const STUDY_STATE = "_state/study.json";
export const STUDY_RULES = Object.freeze({ boxDays: [1, 2, 4, 8, 16], quizMax: 10, quizDefault: 5, options: 4, keepQuizzes: 20, dueMax: 30, statementChars: 300 });

const dayMs = 864e5;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Trộn tất định theo hạt giống (để test lặp lại được). */
function shuffle(xs, rnd) { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function seeded(seed) { let x = Number.parseInt(crypto.createHash("sha256").update(String(seed)).digest("hex").slice(0, 8), 16) >>> 0; return () => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 1) >>> 0; return (x % 1_000_000) / 1_000_000; }; }
/** Thẻ khớp chủ đề: chủ đề nằm trong tên khái niệm, câu thẻ hoặc tên sách (đã bỏ dấu). Chủ đề rỗng = mọi thẻ. */
export const matchTopic = (c, topic) => { const t = fold(topic ?? "").trim(); return !t || fold(`${c.concept} ${c.statement} ${c.doc.title}`).includes(t); };
/** Câu thẻ có nhắc chính tên khái niệm thì che đi, để câu hỏi không lộ đáp án. */
const hide = (statement, concept) => statement.replace(new RegExp(concept.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "…");

/** Dựng câu hỏi trắc nghiệm. cards: thẻ đã duyệt [{ rel, concept, statement, pages, doc }]. → [{ rel, q, options, answer }]. */
export function buildQuiz(cards, { topic = "", n = STUDY_RULES.quizDefault, rnd = Math.random, rules = STUDY_RULES } = {}) {
  const pool = cards.filter((c) => c.statement && c.concept), hit = shuffle(pool.filter((c) => matchTopic(c, topic)), rnd);
  const seen = new Set(), out = [];
  for (const c of hit) {
    if (out.length >= Math.min(n, rules.quizMax)) break;
    const key = fold(c.concept); if (seen.has(key)) continue;
    const others = pool.filter((o) => fold(o.concept) !== key && fold(o.statement) !== fold(c.statement));
    const same = shuffle(others.filter((o) => o.doc.id === c.doc.id), rnd), rest = shuffle(others.filter((o) => o.doc.id !== c.doc.id), rnd);
    const wrong = [...same, ...rest].slice(0, rules.options - 1);
    if (wrong.length < rules.options - 1) continue;
    seen.add(key);
    const opts = shuffle([c, ...wrong], rnd);
    out.push({ rel: c.rel, q: `Câu nào đúng với “${c.concept}”?`, options: opts.map((o) => clip(hide(o.statement, o.concept), rules.statementChars)), answer: opts.indexOf(c) });
  }
  return out;
}

/** Hộp Leitner sau một lần trả lời. */
export function nextBox(cur, right, t, rules = STUDY_RULES) {
  const box = right ? Math.min(rules.boxDays.length, (cur?.box ?? 0) + 1) : 1;
  return { box, due: new Date(t + rules.boxDays[box - 1] * dayMs).toISOString().slice(0, 10), right: (cur?.right ?? 0) + (right ? 1 : 0), wrong: (cur?.wrong ?? 0) + (right ? 0 : 1), last: new Date(t).toISOString() };
}

/** deps: enabled(); getVault(); now; rnd. → { quiz(uid, { topic, n }), answer(uid, id, answers), due(uid, { limit, topic }), review(uid, rel, remembered), stats(uid) }. */
export function createStudy({ enabled = () => false, getVault, now = Date.now, rnd = null, rules = STUDY_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const read = async () => (await getVault().readJson(STUDY_STATE, null)) ?? { users: {} };
  const userOf = (st, uid) => (st.users[uid] ??= { boxes: {}, quizzes: {} });
  async function cards() {
    const vault = getVault(), out = [];
    for (const full of await vault.list(`${KNOWLEDGE_DIR}/`)) {
      const rel = full.slice(BRAIN_ROOT.length + 1);
      if (rel.startsWith(`${PENDING_DIR}/`) || !rel.endsWith(".md")) continue;
      const md = await vault.read(full); if (!md) continue;
      const c = parseCard(md);
      if (c.status === "da-duyet" && c.concept && c.statement) out.push({ rel, ...c });
    }
    return out;
  }
  const back = (c) => ({ rel: c.rel, concept: c.concept, statement: c.statement, conditions: c.conditions ?? null, book: c.doc.title, pages: c.pages });
  const today = () => new Date(now() + 7 * 3_600_000).toISOString().slice(0, 10);

  return {
    enabled: on,
    /** Tạo bài kiểm tra. Không trả đáp án. error "few" khi chưa đủ thẻ khớp chủ đề. */
    async quiz(uid, { topic = "", n = rules.quizDefault } = {}) {
      const id = crypto.randomBytes(6).toString("hex");
      const items = buildQuiz(await cards(), { topic: String(topic ?? "").slice(0, 60), n: Math.max(1, Math.min(rules.quizMax, Number(n) || rules.quizDefault)), rnd: rnd ?? seeded(`${uid}:${id}`), rules });
      if (!items.length) return { ok: false, error: "few" };
      const st = await read(), u = userOf(st, uid);
      u.quizzes[id] = { topic, at: new Date(now()).toISOString(), items: items.map(({ rel, answer }) => ({ rel, answer })) };
      const keep = Object.entries(u.quizzes).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, rules.keepQuizzes);
      u.quizzes = Object.fromEntries(keep);
      await getVault().writeJson(STUDY_STATE, st);
      return { ok: true, id, topic, questions: items.map(({ q, options }) => ({ q, options })) };
    },
    /** Chấm bài: answers = [chỉ số lựa chọn]. Mỗi câu cập nhật hộp ôn của thẻ. Câu sai kèm sách + trang đọc lại. */
    async answer(uid, id, answers) {
      const st = await read(), u = userOf(st, uid), qz = u.quizzes[id];
      if (!qz) return { ok: false, error: "not-found" };
      if (qz.done) return { ok: false, error: "done" };
      const all = new Map((await cards()).map((c) => [c.rel, c])), t = now(), results = [];
      qz.items.forEach((it, i) => {
        const pick = Array.isArray(answers) && Number.isInteger(answers[i]) ? answers[i] : null, right = pick === it.answer, c = all.get(it.rel);
        u.boxes[it.rel] = nextBox(u.boxes[it.rel], right, t, rules);
        results.push({ right, picked: pick, answer: it.answer, ...(c ? back(c) : { rel: it.rel }) });
      });
      qz.done = true;
      await getVault().writeJson(STUDY_STATE, st);
      const reread = results.filter((r) => !r.right && r.book).map((r) => ({ book: r.book, pages: r.pages, concept: r.concept }));
      return { ok: true, score: results.filter((r) => r.right).length, total: results.length, results, reread };
    },
    /** Thẻ đến hạn ôn hôm nay (thẻ chưa học lần nào cũng tính là đến hạn, xếp sau). */
    async due(uid, { limit = rules.dueMax, topic = "" } = {}) {
      const st = await read(), u = userOf(st, uid), d = today();
      const cs = (await cards()).filter((c) => matchTopic(c, topic));
      const dueSeen = cs.filter((c) => u.boxes[c.rel] && u.boxes[c.rel].due <= d).sort((a, b) => u.boxes[a.rel].due.localeCompare(u.boxes[b.rel].due));
      const fresh = cs.filter((c) => !u.boxes[c.rel]);
      const lim = Math.max(1, Math.min(rules.dueMax, Number(limit) || rules.dueMax));
      return { today: d, due: dueSeen.length, unseen: fresh.length, cards: [...dueSeen, ...fresh].slice(0, lim).map((c) => ({ ...back(c), box: u.boxes[c.rel]?.box ?? 0 })) };
    },
    /** Tự chấm khi ôn thẻ: remembered = true / false. */
    async review(uid, rel, remembered) {
      const st = await read(), u = userOf(st, uid), all = new Set((await cards()).map((c) => c.rel));
      if (!all.has(rel)) return { ok: false, error: "not-found" };
      u.boxes[rel] = nextBox(u.boxes[rel], remembered === true, now(), rules);
      await getVault().writeJson(STUDY_STATE, st);
      return { ok: true, ...u.boxes[rel] };
    },
    async stats(uid) {
      const st = await read(), u = userOf(st, uid), d = today(), bx = Object.values(u.boxes);
      return { cards: bx.length, due: bx.filter((b) => b.due <= d).length, byBox: rules.boxDays.map((_, i) => bx.filter((b) => b.box === i + 1).length) };
    },
  };
}
