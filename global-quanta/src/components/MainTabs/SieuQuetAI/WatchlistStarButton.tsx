import type { ReactNode } from "react";
import { Star } from "lucide-react";
import type { PulseState } from "../../../lib/watchlistPulse";
import { pulseView } from "../../../lib/watchlistPulseView";

/**
 * Ngôi sao trước mã trong bảng giá và bảng Siêu Quét (C1 17/12/2026).
 * Bấm sao chỉ mở menu tuỳ chọn danh mục (thêm / ghim / ghi chú / phân tích / bỏ mã kèm Hoàn tác), không tự thêm hay bỏ mã nữa:
 * trước đây một lần bấm nhầm là mất mã khỏi danh mục, kèm ghim và ghi chú. Menu hiện ngay sau nút (xem WatchlistTickerMenu).
 * C7: `pulse` (chỉ có khi Gateway bật watchlistPulse) làm sao phát sáng theo hướng, lực và độ bền (watchlistPulseView.ts).
 * Không có `pulse` thì nút y như trước.
 */
export default function WatchlistStarButton({ ticker, starred, open, onStar, menu, title, pulse }: {
  ticker: string; starred: boolean; open: boolean; onStar: (ticker: string) => void; menu: ReactNode | null; title?: string; pulse?: PulseState | null;
}) {
  const view = pulseView(pulse);
  const baseLabel = starred ? `${ticker} đang trong danh mục, mở tuỳ chọn` : `Mở tuỳ chọn danh mục cho ${ticker}`;
  const baseTitle = title ?? (starred ? "Đang trong danh mục · bấm để ghim, ghi chú hoặc bỏ mã" : "Bấm để thêm vào danh mục");
  return (
    <span className="scan-star-wrap">
      <button type="button" aria-haspopup="menu" aria-expanded={open}
        aria-label={view ? `${baseLabel}; ${view.aria}` : baseLabel}
        title={view ? `${baseTitle}\n${view.title}` : baseTitle}
        onClick={(e) => { e.stopPropagation(); onStar(ticker); }} onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}
        className={`scan-star${starred ? " is-starred" : ""}${open ? " is-open" : ""}${view?.className ? ` ${view.className}` : ""}`} data-testid={`star-${ticker}`}>
        <Star aria-hidden fill={starred ? "currentColor" : "none"} />
      </button>
      {open && menu}
    </span>
  );
}
