import { useEffect, useRef, useState } from "react";
import { isMarketGatewayEnabled, subscribeMarket, type IndexSnapshot, type MarketQuote, type StreamStatus } from "../services/marketDataClient";
import { liveBarFromQuote, liveIndexBar, vnDay } from "../lib/ta-command-center/liveBar";
import type { OhlcvBar } from "../lib/ta-command-center/types";

/**
 * Bản tin có thuộc phiên hôm nay không: có ngày (time / asOf) thì so ngày; không có ngày thì chỉ nhận khi luồng báo phiên đang mở.
 * Cuối tuần / trước 09:00 luồng vẫn gửi giá phiên trước — không được dựng thành nến "hôm nay".
 */
export function isToday(stamp: string | null, today: string, status: StreamStatus | null): boolean {
  if (stamp && /^\d{4}-\d{2}-\d{2}/.test(stamp)) return stamp.slice(0, 10) === today;
  return Boolean(status && status.session && status.session !== "CLOSED");
}

export interface TaLive {
  /** Nến ngày hôm nay từ luồng giá (null ngoài phiên / chưa có giá khớp hôm nay). */
  bar: OhlcvBar | null;
  /** Thời điểm nhận bản tin gần nhất (ms). */
  receivedAt: number | null;
  status: StreamStatus | null;
  /** T-065 ĐĐ PR 8: quote đầy đủ mới nhất của mã (gồm sổ lệnh 10 bước) — cùng luồng, không mở thêm kết nối. Null với chỉ số. */
  quote: MarketQuote | null;
}

/**
 * Luồng giá trực tiếp cho chart tab Kỹ thuật: mã cổ phiếu (quote) hoặc chỉ số (index) đang xem.
 * Gộp bản tin theo nhịp 1 giây — khớp lệnh dồn dập không làm vẽ lại liên tục.
 * `todayInSeries`: nến hôm nay đã có trong chuỗi (Gateway) — để chỉ số giữ mở cửa thật.
 */
export function useTaLive(ticker: string | null, isIndex: boolean, todayInSeries: OhlcvBar | null): TaLive {
  const [state, setState] = useState<TaLive & { ticker: string | null }>({ bar: null, receivedAt: null, status: null, quote: null, ticker: null });
  const pending = useRef<{ quote?: MarketQuote; index?: IndexSnapshot; status?: StreamStatus }>({});
  const existingRef = useRef<OhlcvBar | null>(todayInSeries);
  existingRef.current = todayInSeries;
  useEffect(() => {
    setState({ bar: null, receivedAt: null, status: null, quote: null, ticker });
    pending.current = {};
    if (!ticker || !isMarketGatewayEnabled() || typeof EventSource === "undefined") return;
    const stop = subscribeMarket({
      symbols: isIndex ? [] : [ticker],
      indices: isIndex ? [ticker] : [],
      onQuote: (q) => { if (q.symbol === ticker) pending.current.quote = q; },
      onIndex: (s) => { if (s.code === ticker) pending.current.index = s; },
      onStatus: (s) => { pending.current.status = s; },
    });
    const timer = window.setInterval(() => {
      const p = pending.current;
      if (!p.quote && !p.index && !p.status) return;
      pending.current = {};
      const today = vnDay();
      setState((s) => {
        const status = p.status ?? s.status;
        let bar = s.bar;
        if (p.quote && isToday(p.quote.time ?? p.quote.provenance?.asOf ?? null, today, status)) bar = liveBarFromQuote(p.quote, today);
        else if (p.index && isToday(p.index.provenance?.asOf ?? null, today, status)) bar = liveIndexBar(p.index, today, s.bar, existingRef.current);
        return { bar, receivedAt: p.quote || p.index ? Date.now() : s.receivedAt, status, quote: p.quote ?? s.quote, ticker };
      });
    }, 1000);
    return () => { stop(); window.clearInterval(timer); };
  }, [ticker, isIndex]);
  // Lần vẽ ngay sau khi đổi mã: state còn của mã cũ -> không trả nến của mã cũ.
  if (state.ticker !== ticker) return { bar: null, receivedAt: null, status: null, quote: null };
  return { bar: state.bar, receivedAt: state.receivedAt, status: state.status, quote: state.quote };
}
