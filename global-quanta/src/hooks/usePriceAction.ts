// PA1 (16/12/2026, docs/price-action-dock): một hook Price Action cho mọi nơi hiển thị — Hồ sơ 360° (tab Quyết định) và tab
// Price Action dưới chart Kỹ thuật (PA2). Engine giữ nguyên pa-book-2; hook chỉ lo: danh sách mã + sàn, lọc nến hỏng, nến cuối đã
// đóng chưa, chạy engine với bối cảnh thị trường (lib/price-action/market.ts).
import { useMemo } from "react";
import useSWR from "swr";
import { fetchMarketJson } from "../services/marketDataClient";
import { summarizeBuy, type Bar, type PaBuySummary, type PriceActionResult } from "../lib/price-action/index.ts";
import { analyzeMarketPriceAction, isBarClosed, isIndexTicker, limitFor, normalizeVenue, type Venue } from "../lib/price-action/market.ts";
import type { LimitPct } from "../lib/price-action/math.ts";
import type { VenueMove } from "../lib/price-action/venueMove.ts";
import { useVenueMove } from "./useVenueMove.ts";

export interface Instrument { ticker: string; exchange?: string | null; name?: string | null }
export interface InstrumentList { tickers: Instrument[] }

/** Khoá SWR dùng chung (EvidenceBrainWorkspace làm mới theo khoá này). */
export const PA_INSTRUMENTS_KEY = "market-universe-price-action";

/** Danh sách mã: universe (có tên, ngành) trước, bổ sung mọi mã còn lại từ danh sách chứng khoán đầy đủ (có sàn). */
export async function loadInstruments(): Promise<InstrumentList> {
  const [u, s] = await Promise.allSettled([
    fetchMarketJson<InstrumentList>("/api/market/universe"),
    fetchMarketJson<{ securities?: { symbol: string; exchange?: string | null; name?: string | null }[] }>("/api/market/securities"),
  ]);
  const map = new Map<string, Instrument>();
  if (s.status === "fulfilled") for (const r of s.value?.securities ?? []) map.set(r.symbol.toUpperCase(), { ticker: r.symbol, exchange: r.exchange, name: r.name });
  if (u.status === "fulfilled") for (const r of u.value?.tickers ?? []) {
    const k = r.ticker.toUpperCase(), prev = map.get(k);
    map.set(k, { ...prev, ...r, exchange: r.exchange ?? prev?.exchange ?? null, name: r.name ?? prev?.name ?? null });
  }
  if (!map.size && u.status === "rejected" && s.status === "rejected") throw u.reason;
  return { tickers: [...map.values()] };
}

export function usePaInstruments() {
  return useSWR<InstrumentList>(PA_INSTRUMENTS_KEY, loadInstruments, { revalidateOnFocus: false, dedupingInterval: 300_000 });
}

export interface RawBar { date: string; open: number; high: number; low: number; close?: number | null; volume: number }

/** Bỏ nến hỏng (giá ≤ 0 / không hữu hạn, high/low mâu thuẫn) — cùng điều kiện thẻ Hồ sơ 360° dùng từ pa-book-2. */
export function cleanPaBars(raw: readonly RawBar[]): Bar[] {
  const out: Bar[] = [];
  for (const bar of raw) {
    const { open, high, low, close } = bar;
    if (close == null || ![open, high, low, close].every((v) => v != null && Number.isFinite(v) && v > 0)) continue;
    if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) continue;
    out.push({ date: bar.date, open, high, low, close, volume: bar.volume });
  }
  return out;
}

export interface UsePriceAction {
  bars: Bar[];
  result: PriceActionResult | null;
  buy: PaBuySummary;
  venue: Venue | null;
  /** Mã vừa chuyển HNX -> HOSE (28/12/2026): nến cũ theo sàn cũ. null = không chuyển hoặc chưa đọc được. */
  moved: VenueMove | null;
  /** Biên độ để truyền cho buildPaView / isLimitLocked (null ở khung tuần). Tham chiếu ổn định. */
  limit: LimitPct;
  instrument: Instrument | undefined;
  /** null khi chưa có nến. */
  closed: boolean | null;
  isIndex: boolean;
  instrumentsLoading: boolean;
  instrumentsError: unknown;
  /** Đã có danh sách mã (kể cả bản cũ khi lần làm mới lỗi). */
  instrumentsReady: boolean;
}

/**
 * @param enabled false = không chạy engine (VD Phòng họp AI chỉ cần danh sách mã); danh sách mã vẫn được tải.
 * @param now thời điểm xét nến cuối đã đóng (test truyền cố định).
 */
export function usePriceAction({ ticker, rawBars, priceBasis, timeframe = "D", enabled = true, now }: {
  ticker: string; rawBars: readonly RawBar[]; priceBasis: string | null; timeframe?: string; enabled?: boolean; now?: Date;
}): UsePriceAction {
  const { data: instruments, error: instrumentsError, isLoading: instrumentsLoading } = usePaInstruments();
  const instrument = useMemo(() => instruments?.tickers.find((row) => row.ticker.toUpperCase() === ticker.toUpperCase()), [instruments, ticker]);
  const venue = normalizeVenue(instrument?.exchange);
  const bars = useMemo(() => cleanPaBars(rawBars), [rawBars]);
  const lastDate = bars[bars.length - 1]?.date ?? null;
  // Khung tuần: nến mang ngày thứ Hai (aggregateToWeekly), đóng khi phiên thứ Sáu đã đóng.
  const closed = lastDate ? isBarClosed(timeframe, lastDate, now ?? new Date()) : null;
  const isIndex = isIndexTicker(ticker);
  const moved = useVenueMove(ticker, isIndex ? null : venue, bars[0]?.date ?? null);
  const limit = useMemo(() => limitFor(timeframe, venue, moved), [timeframe, venue, moved]);
  const result = useMemo(() => (enabled && bars.length && !isIndex
    ? analyzeMarketPriceAction({ bars, ticker, timeframe, priceBasis, venue, moved, closed: Boolean(closed) })
    : null), [enabled, bars, isIndex, ticker, timeframe, priceBasis, venue, moved, closed]);
  const buy = useMemo(() => summarizeBuy(result), [result]);
  return {
    bars, result, buy, venue, moved, limit, instrument, closed, isIndex,
    instrumentsLoading: Boolean(instrumentsLoading), instrumentsError, instrumentsReady: Boolean(instruments),
  };
}
