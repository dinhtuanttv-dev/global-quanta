"use client";
// T-149 (Chart Pro C5b, cờ taChartExtras): đồng hồ đếm ngược tới lúc nến cuối đóng — ngay dưới nhãn giá cuối trên trục giá, như TradingView.
// Chỉ hiện khi nến cuối đang hình thành và còn thời gian (ngoài giờ giao dịch: ẩn). Cập nhật mỗi giây; chỉ đổi chữ + vị trí (không vẽ lại chart).
import { useEffect, useRef, useState } from "react";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { fmtCountdown, msToBarClose } from "../../../../lib/ta-command-center/chart/barCountdown";

export default function BarCountdown({ tv, timeframe, active, now = () => Date.now() }: { tv: TVChartManager | null; timeframe: Timeframe; active: boolean; now?: () => number }) {
  const [st, setSt] = useState<{ text: string; y: number; w: number } | null>(null);
  const nowRef = useRef(now);
  nowRef.current = now;
  useEffect(() => {
    if (!tv || !active) { setSt(null); return; }
    const tick = () => {
      const ms = msToBarClose(timeframe, nowRef.current());
      const a = tv.lastPriceAnchor();
      setSt(ms == null || !a ? null : { text: fmtCountdown(ms), y: a.y, w: a.scaleWidth });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tv, timeframe, active]);
  if (!st) return null;
  return (
    <span className="ws-countdown" style={{ top: st.y + 10, width: st.w }} data-testid="bar-countdown" aria-label={`Nến đóng sau ${st.text}`}
      title="Thời gian còn lại tới lúc nến cuối đóng (giờ sàn Việt Nam, phiên kết thúc 15:00)">{st.text}</span>
  );
}
