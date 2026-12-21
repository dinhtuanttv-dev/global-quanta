// T-135 (phương án C PR C6): chế độ học trong AI Thần đèn. "Kiểm tra tôi 5 câu về VSA": trắc nghiệm từ thẻ kiến thức đã duyệt, chấm ngay,
// câu sai kèm sách và trang cần đọc lại. "Thẻ ôn hôm nay": xem khái niệm, mở câu sách, tự chấm Nhớ / Quên (hộp ôn 1, 2, 4, 8, 16 ngày).
import { useEffect, useState, type FormEvent } from "react";
import { answerQuiz, getDue, newQuiz, reviewCard, type DueDoc, type Quiz, type QuizResult } from "../../../lib/obsidian/brainStudyApi";

const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);
const pagesVi = (ps: number[]) => (ps.length === 1 ? `trang ${ps[0]}` : `trang ${ps.join(", ")}`);

export function StudyPanel() {
  const [topic, setTopic] = useState("");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [due, setDue] = useState<DueDoc | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadDue = () => getDue(10).then(setDue).catch((e: unknown) => setNote(msg(e, "Không đọc được thẻ ôn.")));
  useEffect(() => { void loadDue(); }, []);

  async function start(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNote(null); setResult(null);
    try { const q = await newQuiz(topic.trim(), 5); setQuiz(q); setPicks(q.questions.map(() => null)); } catch (err) { setQuiz(null); setNote(msg(err, "Không tạo được bài kiểm tra.")); } finally { setBusy(false); }
  }
  async function submit() {
    if (!quiz) return;
    setBusy(true);
    try { setResult(await answerQuiz(quiz.id, picks)); void loadDue(); } catch (err) { setNote(msg(err, "Không chấm được.")); } finally { setBusy(false); }
  }
  async function review(rel: string, remembered: boolean) {
    setBusy(true);
    try { await reviewCard(rel, remembered); setOpen(null); await loadDue(); } catch (err) { setNote(msg(err, "Không lưu được.")); } finally { setBusy(false); }
  }

  return (
    <section className="gn-inbox" aria-label="Chế độ học" data-testid="genie-study">
      <form className="gn-suggest-act" onSubmit={(e) => void start(e)}>
        <input className="gn-rule-edit" style={{ width: "auto", flex: 1 }} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Chủ đề, ví dụ VSA (để trống: mọi thẻ)" aria-label="Chủ đề kiểm tra" maxLength={60} data-testid="genie-study-topic" />
        <button type="submit" className="genie-btn" disabled={busy} data-testid="genie-study-start">Kiểm tra 5 câu</button>
      </form>
      {note && <p className="gn-a" data-testid="genie-study-note">{note}</p>}
      {quiz && !result && (
        <div data-testid="genie-quiz">
          {quiz.questions.map((q, i) => (
            <fieldset key={i} className="gn-inbox-item"><legend className="gn-meta"><b>{i + 1}. {q.q}</b></legend>
              {q.options.map((o, k) => (
                <label key={k} className="gn-rule"><span><input type="radio" name={`q${i}`} checked={picks[i] === k} onChange={() => setPicks((p) => p.map((x, j) => (j === i ? k : x)))} data-testid={`genie-quiz-${i}-${k}`} /> {o}</span></label>
              ))}
            </fieldset>
          ))}
          <button type="button" className="genie-btn" disabled={busy || picks.some((p) => p == null)} onClick={() => void submit()} data-testid="genie-quiz-submit">Chấm bài</button>
        </div>
      )}
      {result && (
        <div data-testid="genie-quiz-result">
          <p className="gn-a"><b>Đúng {result.score}/{result.total} câu.</b></p>
          {result.results.map((r, i) => (
            <p key={i} className="gn-src-meta" data-right={r.right ? "true" : "false"}>{r.right ? "Đúng" : "Sai"} · {r.concept}: {r.statement} ({r.book}, {pagesVi(r.pages)})</p>
          ))}
          {!!result.reread.length && <p className="gn-a" data-testid="genie-quiz-reread">Nên đọc lại: {result.reread.map((x) => `${x.book}, ${pagesVi(x.pages)} (${x.concept})`).join("; ")}.</p>}
        </div>
      )}
      {due && (
        <div className="gn-prefs" data-testid="genie-due">
          <b>Thẻ ôn hôm nay: {due.due} thẻ đến hạn, {due.unseen} thẻ chưa học</b>
          {due.cards.slice(0, 5).map((c) => (
            <div key={c.rel} className="gn-inbox-item" data-testid="genie-due-card">
              <header className="gn-meta"><b>{c.concept}</b><span>{c.book}, {pagesVi(c.pages)}{c.box ? ` · hộp ${c.box}` : ""}</span></header>
              {open === c.rel ? (
                <>
                  <p className="gn-a">{c.statement}</p>
                  <div className="gn-suggest-act">
                    <button type="button" className="genie-btn" disabled={busy} onClick={() => void review(c.rel, true)} data-testid="genie-due-yes">Nhớ</button>
                    <button type="button" className="genie-btn" disabled={busy} onClick={() => void review(c.rel, false)} data-testid="genie-due-no">Quên</button>
                  </div>
                </>
              ) : <button type="button" className="genie-btn" onClick={() => setOpen(c.rel)} data-testid="genie-due-show">Xem câu sách</button>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
