import { useEffect, useMemo, useRef, useState } from "react";
import { fetchMarketJson, isMarketGatewayEnabled, subscribeMarket, type MarketQuote } from "../services/marketDataClient";
import { useMarketFeatures } from "./useMarketFeatures";
import {
  applyFlowMessage, replayPulse, samePulseView, stepPulse,
  type FlowMessage, type FlowSeries, type PulseBaseline, type PulseState, type VolumeCurve,
} from "../lib/watchlistPulse";

// C5 (kế hoạch "ngôi sao phát sáng"): lực và độ bền của từng mã trong danh mục, tính ngay trên trình duyệt
// bằng đúng hàm thuần mà backtest dùng (src/lib/watchlistPulse.ts).
// - Chỉ chạy khi Gateway báo watchlistPulse === true. Cờ tắt: không gọi mạng, không mở EventSource, trả {} như main.
// - Một EventSource (flow=1) cho cả danh mục, khoá theo TẬP mã đã sắp xếp: cuộn bảng, đổi thứ tự hay vẽ lại
//   không mở lại kết nối. Tối đa 60 mã (giới hạn của Gateway).
// - Không có hẹn giờ: chỉ tính khi có tin flow, quote đổi giá tham chiếu/trần/sàn, hoặc số nền về; và chỉ setState
//   khi phần sao hiển thị (hướng, lực, độ bền, trần/sàn) thật sự đổi.
// Chưa gắn vào giao diện (C7).

export const PULSE_MAX_SYMBOLS = 60;

interface BaselineResponse {
  curves?: Record<string, VolumeCurve | null>;
  symbols?: Record<string, { exchange?: string | null; avgVol20?: number | null; atr14Pct?: number | null }>;
}

interface Limits { refPrice: number | null; ceiling: number | null; floor: number | null }

export type WatchlistPulse = Record<string, PulseState>;

export function useWatchlistPulse(symbols: string[], { enabled = true } = {}): WatchlistPulse {
  const features = useMarketFeatures();
  const on = enabled && features.watchlistPulse && isMarketGatewayEnabled();
  const key = useMemo(
    () => [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, PULSE_MAX_SYMBOLS).sort().join(","),
    [symbols],
  );
  const [pulse, setPulse] = useState<WatchlistPulse>({});

  // Dữ liệu sống giữa các lần vẽ, không gây vẽ lại.
  const series = useRef<Record<string, FlowSeries>>({});
  const states = useRef<Record<string, PulseState | null>>({});
  const limits = useRef<Record<string, Limits>>({});
  const baselines = useRef<Record<string, PulseBaseline>>({});

  // Bản đã đưa ra ngoài: so trước khi gọi setPulse, vì setState kể cả trả lại state cũ vẫn có thể làm React vẽ lại một lần.
  const shown = useRef<Record<string, PulseState | null>>({});

  // Đẩy trạng thái mới ra ngoài chỉ khi phần hiển thị đổi.
  const publish = (symbol: string, next: PulseState | null) => {
    states.current[symbol] = next;
    if (samePulseView(shown.current[symbol], next)) return;
    shown.current[symbol] = next;
    setPulse((prev) => {
      const out = { ...prev };
      if (next) out[symbol] = next; else delete out[symbol];
      return out;
    });
  };

  const inputFor = (symbol: string, s: FlowSeries) => {
    const l = limits.current[symbol];
    return { series: s, baseline: baselines.current[symbol] ?? null, refPrice: l?.refPrice ?? null, ceiling: l?.ceiling ?? null, floor: l?.floor ?? null };
  };

  const replay = (symbol: string) => {
    const s = series.current[symbol];
    if (!s) return;
    publish(symbol, replayPulse({ ...inputFor(symbol, s), through: s.through }));
  };

  // Số nền: một lần cho mỗi mã chưa có, khi tập mã đổi.
  useEffect(() => {
    if (!on || !key) return;
    const need = key.split(",").filter((s) => !baselines.current[s]);
    if (!need.length) return;
    let cancelled = false;
    fetchMarketJson<BaselineResponse>("/api/market/watchlist/baseline", { symbols: need.join(",") })
      .then((res) => {
        if (cancelled) return;
        for (const s of need) {
          const b = res.symbols?.[s];
          if (!b) continue;
          const ex = b.exchange ?? null;
          baselines.current[s] = { avgVol20: b.avgVol20 ?? null, atr14Pct: b.atr14Pct ?? null, exchange: ex, curve: (ex && res.curves?.[ex]) || null };
          replay(s);
        }
      })
      .catch(() => { /* thiếu số nền thì lực giữ 0, không đoán */ });
    return () => { cancelled = true; };
  }, [on, key]);

  // Một luồng SSE cho cả danh mục.
  useEffect(() => {
    if (!on || !key) return;
    const wanted = new Set(key.split(","));
    const onFlow = (msg: FlowMessage) => {
      const symbol = String(msg.symbol ?? "").toUpperCase();
      if (!wanted.has(symbol)) return;
      const prevSeries = series.current[symbol];
      const next = applyFlowMessage(prevSeries, msg);
      series.current[symbol] = next;
      const fresh = msg.mode === "snapshot" || !prevSeries || prevSeries.date !== msg.date;
      if (fresh) { replay(symbol); return; }
      // Delta: bước tiếp từ trạng thái cũ qua từng phút mới.
      let st = states.current[symbol] ?? null;
      const input = inputFor(symbol, next);
      for (const m of msg.minutes) st = stepPulse(st, { ...input, minute: m.minute });
      publish(symbol, st);
    };
    const onQuote = (q: MarketQuote) => {
      const symbol = String(q.symbol ?? "").toUpperCase();
      if (!wanted.has(symbol)) return;
      const old = limits.current[symbol];
      const l: Limits = { refPrice: q.refPrice ?? old?.refPrice ?? null, ceiling: q.ceiling ?? old?.ceiling ?? null, floor: q.floor ?? old?.floor ?? null };
      limits.current[symbol] = l;
      // Chỉ tính lại khi giá tham chiếu/trần/sàn đổi; tick giá thường đã nằm trong tin flow của phút.
      if (!old || old.refPrice !== l.refPrice || old.ceiling !== l.ceiling || old.floor !== l.floor) replay(symbol);
    };
    const stop = subscribeMarket({ symbols: [...wanted], flow: true, onFlow, onQuote });
    return () => {
      stop();
      for (const s of Object.keys(series.current)) if (!wanted.has(s)) { delete series.current[s]; delete states.current[s]; delete shown.current[s]; }
    };
  }, [on, key]);

  // Cờ tắt hoặc mã rời danh mục: không giữ trạng thái cũ.
  useEffect(() => {
    const wanted = new Set(on && key ? key.split(",") : []);
    for (const s of Object.keys(shown.current)) if (!wanted.has(s)) delete shown.current[s];
    setPulse((prev) => {
      const drop = Object.keys(prev).filter((s) => !wanted.has(s));
      if (!drop.length) return prev;
      const out = { ...prev };
      for (const s of drop) delete out[s];
      return out;
    });
  }, [on, key]);

  return pulse;
}
