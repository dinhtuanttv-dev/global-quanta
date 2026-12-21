// T-133 (phương án C PR C4): Sổ tay quy tắc của bạn trong AI Thần đèn. AI chỉ đề xuất; quy tắc vào sổ khi bạn bấm Đồng ý (có thể sửa chữ trước).
// "Rút từ Nhật ký" cần Nhật ký đang mở khoá trên trang này: số liệu chỉ hiện ở đây, không lưu.
import { useEffect, useState } from "react";
import { decideRule, getRulebook, proposeRules, removeRule, type MyRule, type RuleKind, type RuleProposal } from "../../../lib/obsidian/brainRulebookApi";

const KIND_VI: Record<RuleKind, string> = { "giao-dich": "Giao dịch", "tra-loi": "Cách AI trả lời", "dieu-uoc": "Điều ước" };
const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);

export function RulebookPanel({ journalToken = () => null }: { journalToken?: () => string | null }) {
  const [rules, setRules] = useState<MyRule[] | null>(null);
  const [props, setProps] = useState<RuleProposal[]>([]);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getRulebook().then((d) => { if (alive) { setRules(d.rules); setProps(d.proposals); } }).catch((e: unknown) => { if (alive) setNote(msg(e, "Không mở được sổ tay.")); });
    return () => { alive = false; };
  }, []);

  async function fromJournal() {
    setBusy("journal"); setNote(null);
    try {
      const d = await proposeRules(journalToken());
      setRules(d.rules); setProps(d.proposals);
      setNote(d.journal === "ok" ? `Đã đọc ${d.closedTrades ?? 0} vòng đã đóng trong Nhật ký. Số liệu chỉ hiện ở đây, không lưu.` : "Nhật ký đang khoá. Mở khoá ở tab Nhật ký rồi bấm lại.");
    } catch (e) { setNote(msg(e, "Không rút được đề xuất.")); } finally { setBusy(null); }
  }
  async function decide(p: RuleProposal, decision: "approved" | "dismissed") {
    setBusy(p.key); setNote(null);
    try {
      const r = await decideRule({ key: p.key, kind: p.kind, ruleVi: (edit[p.key] ?? p.ruleVi).trim(), decision });
      if (r.rules) setRules(r.rules);
      setProps((xs) => xs.filter((x) => x.key !== p.key));
      setNote(decision === "approved" ? "Đã thêm vào sổ tay." : "Đã bỏ đề xuất này.");
    } catch (e) { setNote(msg(e, "Không lưu được.")); } finally { setBusy(null); }
  }
  async function remove(r: MyRule) {
    setBusy(r.key);
    try { setRules((await removeRule(r.key)).rules); } catch (e) { setNote(msg(e, "Không xoá được.")); } finally { setBusy(null); }
  }

  return (
    <section className="gn-inbox" aria-label="Sổ tay quy tắc của bạn" data-testid="genie-rulebook">
      <div className="gn-suggest-act">
        <button type="button" className="genie-btn" disabled={busy === "journal"} onClick={() => void fromJournal()} data-testid="genie-rules-journal">Rút đề xuất từ Nhật ký</button>
      </div>
      {note && <p className="gn-a" data-testid="genie-rules-note">{note}</p>}
      {props.map((p) => (
        <article key={p.key} className="gn-inbox-item" data-kind="rule-proposal" data-testid="genie-rule-proposal">
          <header className="gn-meta"><b>Đề xuất · {KIND_VI[p.kind]}</b><span>Chờ bạn duyệt</span></header>
          <textarea className="gn-rule-edit" aria-label="Chữ quy tắc" rows={2} maxLength={240} value={edit[p.key] ?? p.ruleVi} onChange={(e) => setEdit((m) => ({ ...m, [p.key]: e.target.value }))} data-testid="genie-rule-text" />
          <p className="gn-src-meta">{p.evidenceVi}</p>
          <div className="gn-suggest-act">
            <button type="button" className="genie-btn" disabled={busy === p.key} onClick={() => void decide(p, "approved")} data-testid="genie-rule-yes">Đồng ý</button>
            <button type="button" className="genie-btn" disabled={busy === p.key} onClick={() => void decide(p, "dismissed")} data-testid="genie-rule-no">Bỏ</button>
          </div>
        </article>
      ))}
      {rules && !rules.length && !props.length && <p className="gn-a" data-testid="genie-rules-empty">Sổ tay chưa có quy tắc nào.</p>}
      {!!rules?.length && (
        <div className="gn-prefs" data-testid="genie-rules">
          <b>Quy tắc của bạn</b>
          {rules.map((r) => (
            <p key={r.key} className="gn-rule" data-testid="genie-rule">
              <span>{KIND_VI[r.kind]}: {r.ruleVi}</span>
              <button type="button" className="genie-btn" disabled={busy === r.key} onClick={() => void remove(r)} aria-label={`Bỏ quy tắc ${r.ruleVi}`}>Bỏ</button>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
