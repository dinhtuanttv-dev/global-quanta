// Thẻ dữ liệu trong hội thoại (A3, docs/than-den/07 §3, R44–R48). Chỉ hiển thị số Gateway đã định dạng; không tính lại.
// Nhãn bằng chứng luôn bằng chữ (không thu thành biểu tượng); nền thẻ không đổi màu theo tín hiệu (R45); độ mới luôn hiện (R48).
import { Pin, PinOff, TriangleAlert } from "lucide-react";
import { evidenceVi, freshnessVi, type CardRow, type GenieCard } from "../core/cards";
import { ddmm } from "../core/lines";
import { CardAlert } from "./CardAlert";

/** A5: công cụ trên thẻ mã (chỉ ở hội thoại Chat v2): ghim so sánh + cảnh báo giá. */
export interface CardTools { pinned: boolean; pinBlockedVi: string | null; onPin: () => void }

const vnd = (x: number) => `${x.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} đ`;
const timeVi = (iso: string | null) => {
  if (!iso) return "Chưa rõ thời điểm";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Chưa rõ thời điểm";
  return `Cập nhật ${d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" })} ${ddmm(d.toISOString())}`;
};

function Rows({ rows }: { rows: CardRow[] }) {
  return (
    <dl className="gn-card-rows">
      {rows.map((r) => (
        <div key={r.id} className="gn-card-row" data-row={r.id}>
          <dt>{r.labelVi}</dt>
          <dd>
            <span className="gn-card-val">{r.valueVi}</span>
            <span className="gn-ev" data-kind={r.evidence} data-testid={`genie-ev-${r.id}`}>{evidenceVi(r.evidence)}</span>
            {r.noteVi && <small className="gn-card-note">{r.noteVi}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AnswerCard({ card, tools }: { card: GenieCard; tools?: CardTools }) {
  const src = card.sources.map((s) => `${s.labelVi}${s.asOf ? ` (${ddmm(s.asOf)})` : ""}`).join(" · ");
  if (card.kind === "market") {
    return (
      <article className="gn-card" data-kind="market" data-testid="genie-card-market" aria-label="Thẻ thị trường">
        <header className="gn-card-head"><b className="gn-card-title">Thị trường</b><span className="gn-card-fresh">{timeVi(card.asOf)}</span></header>
        <Rows rows={card.rows} />
        <footer className="gn-card-src">Nguồn: {src}</footer>
      </article>
    );
  }
  const fr = freshnessVi(card.asOf, card.sessionsBehind);
  return (
    <article className="gn-card" data-kind="ticker" data-testid={`genie-card-${card.ticker}`} aria-label={`Thẻ ${card.ticker}`}>
      <header className="gn-card-head">
        <b className="gn-card-title">{card.ticker}</b>
        <span className="gn-card-place">{card.placeVi}</span>
      </header>
      <div className="gn-card-price">
        <span className="gn-card-close">{card.close != null ? vnd(card.close) : "—"}</span>
        <span className="gn-card-fresh" data-stale={fr.stale} data-testid="genie-card-fresh">{card.close != null ? `Giá ${fr.textVi.charAt(0).toLowerCase()}${fr.textVi.slice(1)}` : fr.textVi}</span>
      </div>
      <Rows rows={card.rows} />
      {card.risk && <div className="genie-risk" data-testid="genie-card-risk"><TriangleAlert aria-hidden /><span><b>Rủi ro chính:</b> {card.risk.textVi}</span></div>}
      {tools && (
        <div className="gn-card-tools">
          <div className="gn-card-tool">
            <button type="button" className="genie-btn" aria-pressed={tools.pinned} disabled={!tools.pinned && tools.pinBlockedVi != null} title={!tools.pinned ? tools.pinBlockedVi ?? undefined : undefined}
              onClick={tools.onPin} data-testid={`genie-pin-${card.ticker}`}>
              {tools.pinned ? <PinOff aria-hidden size={14} /> : <Pin aria-hidden size={14} />}<span>{tools.pinned ? "Bỏ ghim" : "Ghim để so"}</span>
            </button>
            {!tools.pinned && tools.pinBlockedVi && <small className="gn-card-why">{tools.pinBlockedVi}</small>}
          </div>
          <CardAlert ticker={card.ticker} close={card.close} asOf={card.asOf} />
        </div>
      )}
      <footer className="gn-card-src">Nguồn: {src}</footer>
    </article>
  );
}
