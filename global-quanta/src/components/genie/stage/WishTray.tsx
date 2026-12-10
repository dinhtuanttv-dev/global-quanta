// Khay điều ước: 0–3 thẻ (R2/R8). Mỗi thẻ: mã, luận điểm, nguồn kèm bậc (R7), rủi ro chính (R6), mức dừng, miễn trừ. Không có % tin cậy (R5).
import { ArrowRight, TriangleAlert } from "lucide-react";
import { EvidenceBadge } from "../../shared/glass";
import type { WishesDoc } from "../core/types";
import { ddmm } from "../core/lines";

const ORIGIN_VI = { added: "Mới vào Elite HL", backToZone: "Trở lại vùng mua", inZone: "Đang ở vùng mua" } as const;

export function WishTray({ doc, onOpen, onDecision }: { doc: WishesDoc | null; onOpen: (t: string) => void; onDecision: () => void }) {
  if (!doc) return <div className="genie-zero" data-testid="genie-tray-loading"><p>Đang lấy điều ước…</p></div>;
  if (!doc.wishes.length) {
    return (
      <div className="genie-zero" data-testid="genie-zero">
        <p>{doc.reasonVi ?? "Hôm nay tôi không trao điều ước."}</p>
        <button type="button" className="genie-btn" onClick={onDecision}>Mở tab Quyết định <ArrowRight size={14} aria-hidden /></button>
        <p className="genie-disclaimer">{doc.disclaimer}</p>
      </div>
    );
  }
  return (
    <>
      <div className="genie-tray" data-count={doc.wishes.length} data-testid="genie-tray">
        {doc.wishes.map((w) => (
          <article key={w.symbol} className="genie-wish" data-testid={`genie-wish-${w.symbol}`} aria-label={`Điều ước ${w.symbol}`}>
            <div className="genie-wish-top">
              <span className="genie-sym">{w.symbol}</span>
              <span className="genie-rank">{ORIGIN_VI[w.origin]}{w.hlRank != null ? ` · hạng HL ${w.hlRank}` : ""}</span>
              <span className="sp" />
              <EvidenceBadge kind={doc.labelKind} label={`${doc.label}: quy tắc Elite HL, chưa kiểm định`} />
            </div>
            <p className="genie-thesis">{w.thesisVi}</p>
            <div className="genie-srcs">
              {w.sources.map((s) => (
                <span key={s.id} className="genie-chip">{s.labelVi}<EvidenceBadge kind={s.kind} label={s.kind === "evidence" ? "DỮ KIỆN" : s.kind === "descriptive" ? "MÔ TẢ" : "THĂM DÒ"} /></span>
              ))}
            </div>
            <div className="genie-risk"><TriangleAlert aria-hidden /><span><b>Rủi ro chính:</b> {w.keyRiskVi}</span></div>
            {w.stopVi && <div className="genie-stop">{w.stopVi}</div>}
            <button type="button" className="genie-btn genie-open" onClick={() => onOpen(w.symbol)}>Xem phân tích <ArrowRight size={14} aria-hidden /></button>
          </article>
        ))}
      </div>
      <p className="genie-disclaimer" data-testid="genie-disclaimer">
        Dựa trên phiên đóng cửa {ddmm(doc.date)}{doc.status === "LATE" ? ` (chậm ${doc.sessionsBehind ?? 1} phiên)` : ""}. {doc.disclaimer}
      </p>
    </>
  );
}
