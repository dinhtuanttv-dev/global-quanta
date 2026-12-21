// T-134 (phương án C PR C5): vòng tự cải thiện trong AI Thần đèn. Câu bạn từng chấm Sai được hỏi lại mỗi thứ Bảy để bạn chấm lại;
// bản sửa thẻ kiến thức do AI viết từ trang sách chỉ ghi đè thẻ khi bạn bấm Đồng ý.
import { useEffect, useState } from "react";
import { decideFix, getImprove, gradeCheck, runImprove, type CardFix, type ImproveDoc } from "../../../lib/obsidian/brainImproveApi";
import { RichAnswer } from "./RichAnswer";

const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);
const pagesVi = (ps: number[]) => (ps.length === 1 ? `trang ${ps[0]}` : `trang ${ps.join(", ")}`);

export function ImprovePanel({ onTicker }: { onTicker: (t: string) => void }) {
  const [doc, setDoc] = useState<ImproveDoc | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => getImprove().then(setDoc).catch((e: unknown) => setNote(msg(e, "Không đọc được.")));
  useEffect(() => { void load(); }, []);

  async function act(id: string, fn: () => Promise<unknown>, done: string) {
    setBusy(id); setNote(null);
    try { await fn(); setNote(done); await load(); } catch (e) { setNote(msg(e, "Không lưu được.")); } finally { setBusy(null); }
  }
  const r = doc?.report;
  return (
    <section className="gn-inbox" aria-label="Vòng tự cải thiện" data-testid="genie-improve">
      <p className="gn-src-meta" data-testid="genie-improve-report">
        {r ? `Lần chạy ${r.week}: hỏi lại ${r.asked} câu, ${r.proposedFixes} bản sửa thẻ mới; còn ${r.openChecks} câu kiểm, đã sửa ${r.fixedChecks}.` : "Chưa chạy lần nào. Vòng này tự chạy mỗi thứ Bảy 10:00."}
      </p>
      <div className="gn-suggest-act">
        <button type="button" className="genie-btn" disabled={busy === "run"} onClick={() => void act("run", runImprove, "Đã chạy xong.")} data-testid="genie-improve-run" title={`Hỏi lại tối đa ${doc?.maxChecks ?? 10} câu, có gọi AI nên tốn phí`}>Chạy ngay</button>
      </div>
      {note && <p className="gn-a" data-testid="genie-improve-note">{note}</p>}
      {doc?.fixes.map((f: CardFix) => (
        <article key={f.id} className="gn-inbox-item" data-testid="genie-fix">
          <header className="gn-meta"><b>Sửa thẻ “{f.concept}”</b><span>{f.book}, {pagesVi(f.pages)}</span></header>
          <p className="gn-a"><s>{f.oldStatement}</s></p>
          <p className="gn-a">{f.newStatement}</p>
          {f.reasonVi && <p className="gn-src-meta">{f.reasonVi}</p>}
          <div className="gn-suggest-act">
            <button type="button" className="genie-btn" disabled={busy === f.id} onClick={() => void act(f.id, () => decideFix(f.id, "approved"), "Đã sửa thẻ.")} data-testid="genie-fix-yes">Đồng ý</button>
            <button type="button" className="genie-btn" disabled={busy === f.id} onClick={() => void act(f.id, () => decideFix(f.id, "dismissed"), "Đã bỏ bản sửa này.")} data-testid="genie-fix-no">Bỏ</button>
          </div>
        </article>
      ))}
      {doc?.toGrade.map((g) => (
        <article key={g.id} className="gn-inbox-item" data-testid="genie-regrade">
          <header className="gn-meta"><b>{g.question}</b><span>Hỏi lại, chờ bạn chấm</span></header>
          {g.note && <p className="gn-src-meta">Ghi chú lần trước của bạn: {g.note}</p>}
          <RichAnswer text={g.answer} onTicker={onTicker} />
          <div className="gn-suggest-act">
            <button type="button" className="genie-btn" disabled={busy === g.id} onClick={() => void act(g.id, () => gradeCheck(g.id, "dung"), "Đã chấm Đúng.")} data-testid="genie-regrade-yes">Đúng</button>
            <button type="button" className="genie-btn" disabled={busy === g.id} onClick={() => void act(g.id, () => gradeCheck(g.id, "sai"), "Đã chấm Sai.")} data-testid="genie-regrade-no">Sai</button>
          </div>
        </article>
      ))}
      {doc && !doc.fixes.length && !doc.toGrade.length && <p className="gn-a" data-testid="genie-improve-empty">Không có gì chờ bạn.</p>}
    </section>
  );
}
