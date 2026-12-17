import TrustScoreBadge from "./TrustScoreBadge";
import type { CatalystCard as CatalystCardType } from "../../../types/catalyst";
import { Microscope } from "lucide-react";

const HORIZON_LABEL: Record<string, string> = { short: "Ngắn hạn", medium: "Trung hạn", long: "Dài hạn" };
const PRICE_IN_LABEL: Record<string, string> = {
  not_reflected: "Chưa phản ánh vào giá", partially_reflected: "Đã phản ánh một phần", reflected: "Đã phản ánh đủ",
};

// Nguong 55% lay theo TAI-LIEU-NANG-CAP-CHAT-XUC-TAC.md - duoi nguong nay
// ty le thang gan bang tung dong xu (50%), can canh bao ro rang thay vi
// chim trong text phu.
/**
 * V3 (19/11/2026): engine xúc tác trả ĐÚNG 50 khi chưa có số liệu hiệu chỉnh cho nhóm tín hiệu (getWinRate ?? 50) — đo 19/11: 95/95 thẻ.
 * Hiện "50%" là gây hiểu nhầm như một kết quả đo được -> ghi "chưa đủ mẫu".
 */
export const isDefaultWinRate = (winRate: number | null | undefined) => winRate == null || winRate === 50;
export const winRateText = (winRate: number | null | undefined) => (isDefaultWinRate(winRate) ? "chưa đủ mẫu" : `${winRate}%`);

function winRateColor(winRate: number): { bg: string; text: string } {
  if (isDefaultWinRate(winRate)) return { bg: "rgba(148,163,184,0.12)", text: "var(--text-secondary)" };
  if (winRate < 55) return { bg: "rgba(251,191,36,0.15)", text: "#fbbf24" };
  return { bg: "rgba(148,163,184,0.12)", text: "var(--text-secondary)" };
}

interface Props {
  card: CatalystCardType;
  /** Phase 1: khi truyen vao, hien nut mo drawer "Phân tích sâu" (forensics/risk/explain). */
  onOpenAnalysis?: (card: CatalystCardType) => void;
}

export default function CatalystCardRow({ card, onOpenAnalysis }: Props) {
  const isBenefit = card.direction === "benefit";
  const wr = winRateColor(card.historicalWinRate);

  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: 3, padding: "8px 10px",
      borderLeft: `2px solid ${isBenefit ? "var(--positive)" : "var(--negative)"}`,
      background: "var(--bg-surface)", borderRadius: 6, marginBottom: 6,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {onOpenAnalysis ? (
          <button type="button" onClick={() => onOpenAnalysis(card)} title={`Phân tích sâu ${card.ticker}`}
            style={{ fontWeight: 700, fontSize: 12.5, background: "transparent", border: 0, padding: 0, color: "var(--text-primary)", cursor: "pointer", textDecoration: "underline dotted" }}>
            {card.ticker}
          </button>
        ) : <span style={{ fontWeight: 700, fontSize: 12.5 }}>{card.ticker}</span>}
        <span style={{ fontSize: 10, color: isBenefit ? "var(--positive)" : "var(--negative)", fontWeight: 600 }}>
          {isBenefit ? "Tích cực" : "Tiêu cực"}
        </span>
        <TrustScoreBadge trustScore={card.trustScore} />
        {card.isConflicted && (
          <span style={{ fontSize: 10, color: "#fbbf24", fontWeight: 700 }}>⚠ Mâu thuẫn tín hiệu</span>
        )}
        {/* MOI (2026-09-11): chi hien khi that su "buy" - du lieu that tu ban
            tin HOSE hang ngay (Top 5 CP mua rong). KHONG hien badge "sell"
            vi ban tin HOSE khong cong bo danh sach ban rong tuong ung -
            "none" nghia la KHONG CO TIN HIEU RO RANG, khong phai "dang ban". */}
        {card.foreignFlowDirection === "buy" && (
          <span style={{ fontSize: 10, color: "#60a5fa", fontWeight: 700, background: "rgba(96,165,250,0.12)", padding: "1px 6px", borderRadius: 8 }}>
            🌐 Khối ngoại mua ròng
          </span>
        )}
        <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700 }}>{card.compositeScore}</span>
      </div>
      <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: 0 }}>{card.sourceTitle}</p>
      <div style={{ display: "flex", gap: 8, fontSize: 10, color: "var(--text-tertiary)", flexWrap: "wrap", alignItems: "center" }}>
        <span>{HORIZON_LABEL[card.horizon] ?? card.horizon}</span>
        <span title={card.priceInStatus === "not_reflected" ? "Engine cũng xếp vào mục này khi thiếu dữ liệu giá 3 tháng (RS3M) — không chắc là giá chưa phản ánh." : undefined}>{PRICE_IN_LABEL[card.priceInStatus] ?? card.priceInStatus}{card.priceInStatus === "not_reflected" ? "*" : ""}</span>
        <span>Xác nhận chéo: {card.corroborationCount} nguồn</span>
        <span title={isDefaultWinRate(card.historicalWinRate) ? "Nhóm tín hiệu này chưa có số liệu đối chiếu giá đủ để tính tỷ lệ thắng." : "Tỷ lệ tăng giá thô 5 phiên của nhóm tín hiệu cùng loại, không phải lợi suất vượt trội."} style={{
          background: wr.bg, color: wr.text, fontWeight: 700, padding: "1px 6px", borderRadius: 8,
        }}>
          Tỷ lệ thắng: {winRateText(card.historicalWinRate)}
        </span>
        {onOpenAnalysis && (
          <button
            onClick={() => onOpenAnalysis(card)}
            style={{
              marginLeft: "auto", display: "flex", alignItems: "center", gap: 4,
              fontSize: 10, fontWeight: 700, color: "var(--q-text)",
              background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.25)",
              borderRadius: 8, padding: "2px 8px", cursor: "pointer",
            }}
            title="Giải thích điểm, sức khoẻ tài chính & quản trị rủi ro"
          >
            <Microscope size={11} /> Phân tích sâu
          </button>
        )}
      </div>
    </div>
  );
}
