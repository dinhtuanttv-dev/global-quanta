// Lịch sử hội thoại của sân khấu (A3, docs/than-den/07 C5–C7, R47). Mỗi lượt: câu hỏi, câu trả lời, cách trả lời (chữ), nguồn, thẻ, nút.
// Không tự dẫn đường: chỉ khi người dùng bấm nút (C6).
import { useEffect, useRef } from "react";
import { ArrowRight, CornerDownRight } from "lucide-react";
import type { AskAnswer } from "../core/types";
import { TIER_VI, answerActions, sourcesVi, type Turn } from "../core/thread";
import { AnswerCard } from "./AnswerCard";
import { CompareCards } from "./CompareCards";
import { MAX_PINS, isPinned, type TickerCard } from "../core/compare";
import { tierModelVi } from "../core/sources";
import { SourceList } from "./SourceList";
import { RevealText } from "./RevealText";
import { RichAnswer } from "./RichAnswer";
import { HarvestButton } from "./HarvestButton";
import { FeedbackButtons } from "./FeedbackButtons";

/** A5: ghim so sánh (C9) + gợi ý hỏi tiếp (C11). Không truyền -> như A3. */
export interface ThreadExtras {
  pins: readonly TickerCard[];
  onPin: (card: TickerCard) => void;
  /** Câu hỏi tiếp cho lượt cuối; bấm chỉ điền ô hỏi (không tự gửi). */
  followUps: readonly string[];
  onFollowUp: (q: string) => void;
}

export function ChatThread({ turns, onOpen, onPanel, extras, reduced = false, harvest = false, feedback = false, rich = false }: { turns: readonly Turn[]; onOpen: (focus: NonNullable<AskAnswer["focus"]>) => void; onPanel: (panel: "wishes" | "ledger") => void; extras?: ThreadExtras; reduced?: boolean; harvest?: boolean; feedback?: boolean; rich?: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const last = turns[turns.length - 1];
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [turns.length, last?.answer, last?.error]);
  return (
    <section className="gn-thread" aria-label="Hội thoại với AI Thần đèn" data-testid="genie-thread">
      {extras && <CompareCards pins={extras.pins} onUnpin={(t) => { const p = extras.pins.find((x) => x.ticker === t); if (p) extras.onPin(p); }} />}
      {turns.map((t) => {
        // T-106: bậc D có nguồn hai loại (danh sách đánh số) + chữ hiện dần + bậc / model bằng chữ; bậc khác y như A3.
        const a = t.answer, d = a?.tier === "D", src = a && !d ? sourcesVi(a.sources) : null;
        return (
          <div key={t.id} className="gn-turn" data-testid="genie-turn">
            <p className="gn-q"><span className="sr-only">Bạn hỏi: </span>{t.question}</p>
            {!a && !t.error && <p className="gn-a gn-wait" data-testid="genie-turn-wait">Đang trả lời…</p>}
            {t.error && <p className="gn-a" data-testid="genie-turn-error">{t.error}</p>}
            {a && (
              <div className="gn-a">
                {/* T-122: brainAssistUi → kết luận + danh sách, mã bấm được; tắt → như trước. */}
                {d && rich ? <RichAnswer text={a.text} onTicker={(ticker) => onOpen({ ticker })} />
                  : d ? <RevealText className="gn-a-text" text={a.text} reduced={reduced} /> : <p className="gn-a-text">{a.text}</p>}
                <p className="gn-meta">
                  {a.tier && <span data-testid="genie-turn-tier">Cách trả lời: {TIER_VI[a.tier]}</span>}
                  {d && <span data-testid="genie-turn-model">{tierModelVi(a.tier, a.model)}</span>}
                  {src && <span>{src}</span>}
                </p>
                {d && <SourceList sources={a.sources} onOpen={onOpen} />}
                {d && harvest && a.answerId && <HarvestButton answerId={a.answerId} />}
                {d && feedback && a.answerId && <FeedbackButtons answerId={a.answerId} />}
                {t.cards.length > 0 && <div className="gn-cards" data-count={t.cards.length}>{t.cards.map((c, i) => <AnswerCard key={`${c.kind}-${i}`} card={c}
                  tools={extras && c.kind === "ticker" ? { pinned: isPinned(extras.pins, c.ticker), pinBlockedVi: extras.pins.length >= MAX_PINS ? `Đã ghim đủ ${MAX_PINS} mã; bỏ ghim một mã trước.` : null, onPin: () => extras.onPin(c) } : undefined} />)}</div>}
                {answerActions(a).map((x) => (
                  <button key={x.labelVi} type="button" className="genie-btn gn-act" data-testid="genie-turn-open"
                    onClick={() => { if (x.kind === "panel" && a.focus?.panel) onPanel(a.focus.panel); else if (a.focus) onOpen(a.focus); }}>
                    {x.labelVi} <ArrowRight size={14} aria-hidden />
                  </button>
                ))}
                {extras && t === last && extras.followUps.length > 0 && (
                  <div className="gn-follow" data-testid="genie-follow-ups" aria-label="Gợi ý hỏi tiếp (bấm để điền, chưa gửi)">
                    {extras.followUps.map((f) => (
                      <button key={f} type="button" className="genie-btn" onClick={() => extras.onFollowUp(f)} data-testid="genie-follow-up"><CornerDownRight aria-hidden size={12} />{f}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div ref={end} />
    </section>
  );
}
