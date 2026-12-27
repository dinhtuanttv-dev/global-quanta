"use client";
import type { NoteFocus } from "./smartnote/PatternNotesBlock";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTaLive } from "../../../hooks/useTaLive";
import { mergeLiveDaily, vnDay } from "../../../lib/ta-command-center/liveBar";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";

/** Nhịp gộp nến hôm nay vào chuỗi để tính lại phân tích (nến + giá vẫn cập nhật mỗi giây). */
const ANALYSIS_LIVE_MS = 60_000;
import { RefreshCw, AlertCircle } from "lucide-react";
import { useTaSeries, PRICE_BASIS_LABEL, SeriesLoadError } from "../../../hooks/useTaSeries";
import TVChartPanel, { type ChartHighlight } from "./TVChartPanel";
import { TA_INDICES } from "./TickerSelector";
import type { PatternMatch } from "../../../lib/ta-command-center/types";

interface Props {
  ticker: string;
  onRequestTickerChange?: (ticker: string) => void;
  // ĐÃ THÊM — truyền xuyên qua tới TVChartPanel, để tầng cha
  // (TaVnIndexTab.tsx) có thể ra lệnh khoanh vùng ngày trên biểu đồ khi
  // người dùng chọn 1 pattern ở Pattern Scanner (nay chỉ còn 1 instance
  // duy nhất, không còn nhân bản).
  highlightPattern?: PatternMatch | null;
  /** Super Chart SC4: khoanh vùng mẫu hình được chọn ở Pattern Scanner v2. */
  highlight?: ChartHighlight | null;
  /** Super Chart SC1: ô chọn mã nằm trong thanh đầu của workspace (cả khi đang tải / lỗi). */
  tickerSlot?: ReactNode;
  /** Smart Note v2 (N3): bộ lọc vừa chọn mã -> mở Smart Note ở nhóm mô hình của bộ lọc đó. */
  noteFocus?: NoteFocus | null;
  /** T-054: tab con Phân tích đang hiện (truyền xuống TVChartPanel). Mặc định true. */
  paneVisible?: boolean;
}

export default function TaCommandCenterTab({ ticker, onRequestTickerChange, highlightPattern, highlight, tickerSlot, noteFocus = null, paneVisible = true }: Props) {
  const { bars, isLoading, error, priceBasis, corporateActions, warnings, provenance, quality, retry } = useTaSeries(ticker);
  // VN-Index cho so sánh sức mạnh tương đối (Wyckoff W2); SWR dùng chung cache khi đã xem VN-Index.
  const benchmark = useTaSeries(TA_INDICES.some((x) => x.symbol === ticker) ? null : "VNINDEX");
  // Giá trực tiếp (05/12/2026): luồng SSI -> nến hôm nay. Chart vẽ nến cuối mỗi giây (liveBar); phân tích (SMC, Elliott…) chỉ tính lại
  // khi nến hôm nay được gộp vào chuỗi — tối đa mỗi 60 giây, để chart không nặng.
  const isIndex = TA_INDICES.some((x) => x.symbol === ticker);
  const lastBar = bars.length ? bars[bars.length - 1] : null;
  const live = useTaLive(ticker, isIndex, lastBar && lastBar.date === vnDay() ? lastBar : null);
  const [analysisLive, setAnalysisLive] = useState<{ ticker: string; bar: OhlcvBar } | null>(null);
  const appliedAt = useRef(0);
  // T-260: đổi mã -> chart bị thay bằng khung "đang tải" rồi dựng lại. Trên điện thoại bảng đang mở (vd Nền giá) phải còn mở.
  const mobileDock = useRef(false);
  useEffect(() => {
    if (!live.bar) return;
    const now = Date.now();
    const cur = analysisLive?.ticker === ticker ? analysisLive.bar : null;
    if (cur && cur.date === live.bar.date && now - appliedAt.current < ANALYSIS_LIVE_MS) return;
    appliedAt.current = now;
    setAnalysisLive({ ticker, bar: live.bar });
  }, [live.bar, ticker]); // eslint-disable-line react-hooks/exhaustive-deps
  // Chỉ gộp nến của ĐÚNG mã đang xem (lần vẽ ngay sau khi đổi mã, state còn của mã cũ).
  const chartBars = useMemo(() => mergeLiveDaily(bars, analysisLive?.ticker === ticker ? analysisLive.bar : null), [bars, analysisLive, ticker]);

  if (isLoading || error) return (
    <div className="space-y-2">
      {tickerSlot && <div className="ws-bar ws-head">{tickerSlot}</div>}
      <div className={`h-64 flex items-center justify-center gap-2 text-xs ${error ? "text-red-300" : "text-slate-400"}`}>
        {error ? (
          // A3 (D-07): lỗi phân loại (mạng / không có mã / lỗi máy chủ) + thử lại — không gộp mọi lỗi thành "không có dữ liệu".
          <span role="alert" className="inline-flex flex-wrap items-center justify-center gap-2" data-testid="series-error" data-kind={error instanceof SeriesLoadError ? error.kind : "unknown"}>
            <AlertCircle className="w-4 h-4" /> {ticker}: {error.message}
            {(error instanceof SeriesLoadError && error.kind === "notFound") ? null : <button type="button" className="ws-btn ws-btn-sm" onClick={retry}>Thử lại</button>}
          </span>
        ) : <><RefreshCw className="w-4 h-4 animate-spin" /> Đang tải dữ liệu {ticker}…</>}
      </div>
    </div>
  );

  return (
    <TVChartPanel mobileDock={mobileDock} bars={chartBars} liveBar={live.bar} liveAt={live.receivedAt} liveQuote={live.quote} liveSession={live.status?.session ?? null} liveSessionAt={live.status?.updatedAt ?? null} ticker={ticker} onRequestTickerChange={onRequestTickerChange} highlightPattern={highlightPattern} highlight={highlight} noteFocus={noteFocus}
      corporateActions={corporateActions} benchmarkBars={benchmark.bars.length ? benchmark.bars : null} benchmarkProvenance={benchmark.provenance} tickerSlot={tickerSlot} paneVisible={paneVisible}
      dataContext={{ priceBasis, label: PRICE_BASIS_LABEL[priceBasis], warnings, provenance, quality }} />
  );
}
