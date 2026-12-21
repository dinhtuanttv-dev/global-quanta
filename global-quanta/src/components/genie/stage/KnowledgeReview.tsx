// T-106 (docs/than-den/08 mục 11): "Kiến thức chờ duyệt" trong AI Thần đèn — thẻ Người học rút từ sách (T-105). Duyệt thì bậc D mới dùng thẻ;
// Sửa giữ thẻ ở hàng chờ; Bỏ hai bước. Chỉ chủ dự án (Gateway trả 403 cho người khác). Mọi nội dung thẻ là MÔ TẢ, không phải tín hiệu.
import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { approveCard, CARD_KIND_VI, editCard, listPendingCards, rejectCard, type KnowledgeCard } from "../../../lib/obsidian/brainKnowledgeApi";

const pagesVi = (p: number[]) => (p.length ? (p.length === 1 ? `trang ${p[0]}` : `trang ${p[0]}–${p[p.length - 1]}`) : "không rõ trang");
const errVi = (e: unknown) => ((e as { status?: number })?.status === 403 ? "Chỉ chủ dự án xem và duyệt được thẻ kiến thức." : (e as { status?: number })?.status === 401 ? "Cần đăng nhập để duyệt thẻ kiến thức." : (e as Error)?.message || "Chưa tải được thẻ.");

export function KnowledgeReview() {
  const [cards, setCards] = useState<KnowledgeCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ path: string; concept: string; statement: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setCards((await listPendingCards()).cards); setError(null); } catch (e) { setError(errVi(e)); setCards([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (path: string, fn: () => Promise<unknown>, doneVi: string) => {
    setBusy(path); setNote(null);
    try { await fn(); setCards((l) => (l ?? []).filter((c) => c.path !== path)); setNote(doneVi); setEditing(null); setConfirm(null); }
    catch (e) { setNote(errVi(e)); } finally { setBusy(null); }
  };
  const saveEdit = async () => {
    if (!editing) return;
    setBusy(editing.path);
    try { const c = await editCard(editing.path, { concept: editing.concept, statement: editing.statement }); setCards((l) => (l ?? []).map((x) => (x.path === editing.path ? { ...x, ...c, path: x.path, book: x.book } : x))); setEditing(null); setNote("Đã sửa, thẻ vẫn chờ duyệt."); }
    catch (e) { setNote(errVi(e)); } finally { setBusy(null); }
  };
  return (
    <section className="gn-know" aria-label="Kiến thức chờ duyệt" data-testid="genie-knowledge">
      <p className="gn-know-head">Thẻ kiến thức Người học rút từ sách. Bạn duyệt thẻ nào thì AI Thần đèn mới dùng thẻ đó (nhãn MÔ TẢ, không phải tín hiệu mua bán).</p>
      {error && <p className="gn-know-note" data-testid="genie-knowledge-error">{error}</p>}
      {note && <p className="gn-know-note" role="status" data-testid="genie-knowledge-note">{note}</p>}
      {cards === null && <p className="gn-know-note">Đang tải…</p>}
      {cards?.length === 0 && !error && <p className="gn-know-note" data-testid="genie-knowledge-empty">Không có thẻ nào chờ duyệt.</p>}
      <ul className="gn-know-list">
        {(cards ?? []).map((c) => (
          <li key={c.path} className="gn-know-card" data-testid="genie-knowledge-card">
            <p className="gn-know-meta">{c.book} · {pagesVi(c.pages)} · {CARD_KIND_VI[c.kind] ?? c.kind}</p>
            {editing?.path === c.path ? (
              <form onSubmit={(e) => { e.preventDefault(); void saveEdit(); }} className="gn-know-edit">
                <input value={editing.concept} onChange={(e) => setEditing({ ...editing, concept: e.target.value })} maxLength={80} aria-label="Tên khái niệm" data-testid="genie-knowledge-concept" />
                <textarea value={editing.statement} onChange={(e) => setEditing({ ...editing, statement: e.target.value })} maxLength={600} rows={3} aria-label="Nội dung thẻ" data-testid="genie-knowledge-statement" />
                <div className="gn-know-acts">
                  <button type="submit" className="genie-btn" disabled={busy === c.path} data-testid="genie-knowledge-save">Lưu sửa</button>
                  <button type="button" className="genie-btn" onClick={() => setEditing(null)}>Huỷ</button>
                </div>
              </form>
            ) : (
              <>
                <p className="gn-know-title"><b>{c.concept}</b></p>
                <p className="gn-know-text">{c.statement}</p>
                {c.conditions && <p className="gn-know-text">Điều kiện: {c.conditions}</p>}
                <div className="gn-know-acts">
                  <button type="button" className="genie-btn" disabled={busy === c.path} onClick={() => void run(c.path, () => approveCard(c.path), `Đã duyệt "${c.concept}".`)} data-testid="genie-knowledge-approve"><Check size={13} aria-hidden /> Duyệt</button>
                  <button type="button" className="genie-btn" disabled={busy === c.path} onClick={() => setEditing({ path: c.path, concept: c.concept, statement: c.statement })} data-testid="genie-knowledge-edit"><Pencil size={13} aria-hidden /> Sửa</button>
                  {confirm === c.path ? (
                    <>
                      <button type="button" className="genie-btn" disabled={busy === c.path} onClick={() => void run(c.path, () => rejectCard(c.path), `Đã bỏ "${c.concept}".`)} data-testid="genie-knowledge-reject-confirm">Bỏ hẳn thẻ này</button>
                      <button type="button" className="genie-btn" onClick={() => setConfirm(null)}>Giữ lại</button>
                    </>
                  ) : (
                    <button type="button" className="genie-btn" disabled={busy === c.path} onClick={() => setConfirm(c.path)} data-testid="genie-knowledge-reject"><Trash2 size={13} aria-hidden /> Bỏ</button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
