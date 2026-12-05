import { useEffect, useMemo, useRef, useState } from "react";
import { fetchMarketJson, isMarketGatewayEnabled, subscribeMarket, type MarketQuote } from "../services/marketDataClient";

// Bảng giá trực tuyến: giữ NGUYÊN quote (3 bước giá mua/bán, trần/sàn/TC, cao/thấp, tổng KL) cho các mã
// đang hiển thị. Ảnh chụp ban đầu qua REST /api/market/quotes (≤ 200 mã/lần), sau đó cập nhật theo
// stream SSE của Gateway; gộp tick và vẽ lại tối đa mỗi `flushMs`. Ghi nhận hướng thay đổi giá để nháy ô.

export type FlashDir = "up" | "down";
export interface BoardState {
  quotes: Record<string, MarketQuote>;
  /** Mã -> hướng thay đổi giá khớp gần nhất + thời điểm (ms) để nháy ô trong ~1 giây. */
  flash: Record<string, { dir: FlashDir; at: number }>;
}

// Lô nhỏ, chạy song song: mã chưa có trong stream phải lấy từ REST của SSI (chậm) -> các dòng hiện dần
// thay vì chờ cả lô lớn; stream SSE vẫn cập nhật song song.
const SNAPSHOT_BATCH = 12;
const SNAPSHOT_PARALLEL = 3;

export function useBoardQuotes(symbols: string[], { flushMs = 500, enabled = true } = {}) {
  const key = useMemo(() => [...new Set(symbols.map((s) => s.toUpperCase()))].sort().join(","), [symbols]);
  const [state, setState] = useState<BoardState>({ quotes: {}, flash: {} });
  const known = useRef(new Set<string>());
  const [now, setNow] = useState(() => Date.now());

  // Ảnh chụp REST cho mã chưa có dữ liệu.
  useEffect(() => {
    if (!enabled || !key || !isMarketGatewayEnabled()) return;
    const need = key.split(",").filter((s) => !known.current.has(s));
    if (!need.length) return;
    let cancelled = false;
    const batches: string[][] = [];
    for (let i = 0; i < need.length; i += SNAPSHOT_BATCH) batches.push(need.slice(i, i + SNAPSHOT_BATCH));
    const worker = async () => {
      for (let batch = batches.shift(); batch; batch = batches.shift()) {
        try {
          const res = await fetchMarketJson<{ quotes: Record<string, MarketQuote> }>("/api/market/quotes", { symbols: batch.join(",") });
          if (cancelled) return;
          for (const s of batch) known.current.add(s);
          setState((prev) => {
            const quotes = { ...prev.quotes };
            // Không ghi đè quote stream mới hơn bằng ảnh chụp.
            for (const [s, q] of Object.entries(res.quotes ?? {})) if (!quotes[s]) quotes[s] = stampForeign(q);
            return { ...prev, quotes };
          });
        } catch { /* bỏ qua: stream vẫn cập nhật */ }
      }
    };
    for (let k = 0; k < SNAPSHOT_PARALLEL; k++) void worker();
    return () => { cancelled = true; };
  }, [key, enabled]);

  // Stream SSE: gộp tick, vẽ lại theo nhịp.
  useEffect(() => {
    if (!enabled || !key || !isMarketGatewayEnabled()) return;
    let pending: Record<string, MarketQuote> = {};
    const timer = setInterval(() => {
      setNow(Date.now());
      if (!Object.keys(pending).length) return;
      const batch = pending;
      pending = {};
      setState((prev) => {
        const quotes = { ...prev.quotes };
        const flash = { ...prev.flash };
        const at = Date.now();
        for (const [s, q] of Object.entries(batch)) {
          const old = quotes[s];
          if (old?.price && q.price && q.price !== old.price) flash[s] = { dir: q.price > old.price ? "up" : "down", at };
          quotes[s] = old ? mergeQuote(old, q) : q;
          known.current.add(s);
        }
        return { quotes, flash };
      });
    }, flushMs);
    const stop = subscribeMarket({
      symbols: key.split(","),
      onQuote: (q: MarketQuote) => { const s = stampForeign(q); pending[q.symbol] = pending[q.symbol] ? mergeQuote(pending[q.symbol], s) : s; },
    });
    return () => { clearInterval(timer); stop(); };
  }, [key, enabled, flushMs]);

  return { ...state, now, enabled: isMarketGatewayEnabled() };
}

/** OG1: ghi thời điểm nhận số khối ngoại (chỉ khi bản tin có trường này) để bảng giá biết số NN cũ hay mới. */
export function stampForeign(q: MarketQuote, at: number = Date.now()): MarketQuote {
  return q.foreignBuyVolume != null || q.foreignSellVolume != null ? { ...q, foreignAt: at } : q;
}

/** Bản tin stream có thể thiếu trường (VD chỉ đổi bước giá) -> giữ giá trị cũ cho trường rỗng. */
export function mergeQuote(prev: MarketQuote, next: MarketQuote): MarketQuote {
  const out = { ...prev } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out as unknown as MarketQuote;
}
