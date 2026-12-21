// T-106 (docs/than-den/08 mục 11): danh sách nguồn hai loại dưới câu trả lời bậc D. Ghi chú / sách mở bằng Obsidian trên máy (obsidian://),
// dữ liệu tab mở đúng tab trên web khi người dùng bấm (C6). Tên kho Obsidian đặt một lần, lưu ở máy.
import { useState } from "react";
import { ArrowRight, BookOpen, ExternalLink } from "lucide-react";
import type { AskFocus, AskSource } from "../core/types";
import { readVault, saveVault, sourceItems } from "../core/sources";

export function SourceList({ sources, onOpen }: { sources: readonly AskSource[]; onOpen: (focus: AskFocus) => void }) {
  const [vault, setVault] = useState(readVault);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(vault);
  const items = sourceItems(sources, vault);
  if (!items.length) return null;
  return (
    <div className="gn-src" data-testid="genie-sources">
      <ol className="gn-src-list" aria-label="Nguồn của câu trả lời">
        {items.map((s) => (
          <li key={`${s.kind}-${s.n}`} className="gn-src-item" data-kind={s.kind} data-testid="genie-source">
            <span className="gn-src-n">[{s.n}]</span>
            {s.kind === "tab" && s.tab ? (
              <button type="button" className="genie-btn gn-src-open" onClick={() => onOpen({ tab: s.tab ?? undefined })} data-testid="genie-source-tab">
                {s.labelVi} <ArrowRight size={12} aria-hidden />
              </button>
            ) : s.href ? (
              <a className="gn-src-link" href={s.href} data-testid="genie-source-note" title="Mở ghi chú trong Obsidian trên máy này">
                {s.book && <BookOpen size={12} aria-hidden />}{s.labelVi} <ExternalLink size={11} aria-hidden />
              </a>
            ) : <span>{s.labelVi}</span>}
            {s.metaVi && <span className="gn-src-meta">{s.metaVi}</span>}
          </li>
        ))}
      </ol>
      {items.some((s) => s.href) && (editing ? (
        <form className="gn-src-vault" onSubmit={(e) => { e.preventDefault(); setVault(saveVault(draft)); setEditing(false); }}>
          <label>Tên kho Obsidian trên máy này <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} data-testid="genie-vault-input" /></label>
          <button type="submit" className="genie-btn" data-testid="genie-vault-save">Lưu</button>
        </form>
      ) : (
        <button type="button" className="genie-btn gn-src-vault-btn" onClick={() => { setDraft(vault); setEditing(true); }} data-testid="genie-vault-edit">
          Kho Obsidian: {vault} (đổi)
        </button>
      ))}
    </div>
  );
}
