// Lịch sử hội thoại của sân khấu (A3, docs/than-den/07 C5–C7, R47). Mỗi lượt: câu hỏi, câu trả lời, cách trả lời (chữ), nguồn, thẻ, nút.
// Không tự dẫn đường: chỉ khi người dùng bấm nút (C6).
import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import type { AskAnswer } from "../core/types";
import { TIER_VI, answerActions, sourcesVi, type Turn } from "../core/thread";
import { AnswerCard } from "./AnswerCard";

export function ChatThread({ turns, onOpen, onPanel }: { turns: readonly Turn[]; onOpen: (focus: NonNullable<AskAnswer["focus"]>) => void; onPanel: (panel: "wishes" | "ledger") => void }) {
  const end = useRef<HTMLDivElement>(null);
  const last = turns[turns.length - 1];
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [turns.length, last?.answer, last?.error]);
  return (
    <section className="gn-thread" aria-label="Hội thoại với ĐĂNG" data-testid="genie-thread">
      {turns.map((t) => {
        const a = t.answer, src = a ? sourcesVi(a.sources) : null;
        return (
          <div key={t.id} className="gn-turn" data-testid="genie-turn">
            <p className="gn-q"><span className="sr-only">Bạn hỏi: </span>{t.question}</p>
            {!a && !t.error && <p className="gn-a gn-wait" data-testid="genie-turn-wait">Đang trả lời…</p>}
            {t.error && <p className="gn-a" data-testid="genie-turn-error">{t.error}</p>}
            {a && (
              <div className="gn-a">
                <p className="gn-a-text">{a.text}</p>
                <p className="gn-meta">
                  {a.tier && <span data-testid="genie-turn-tier">Cách trả lời: {TIER_VI[a.tier]}</span>}
                  {src && <span>{src}</span>}
                </p>
                {t.cards.length > 0 && <div className="gn-cards" data-count={t.cards.length}>{t.cards.map((c, i) => <AnswerCard key={`${c.kind}-${i}`} card={c} />)}</div>}
                {answerActions(a).map((x) => (
                  <button key={x.labelVi} type="button" className="genie-btn gn-act" data-testid="genie-turn-open"
                    onClick={() => { if (x.kind === "panel" && a.focus?.panel) onPanel(a.focus.panel); else if (a.focus) onOpen(a.focus); }}>
                    {x.labelVi} <ArrowRight size={14} aria-hidden />
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div ref={end} />
    </section>
  );
}
