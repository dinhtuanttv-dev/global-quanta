// T-255 (cờ ta4h): nến GIỜ lịch sử dài cho khung 4 giờ (Gateway GET /api/market/ta-hours). Lần đầu mở một mã, Gateway trả 60 ngày gần nhất
// rồi tải phần cũ ở nền; khi chưa xong thì hỏi lại mỗi 15 giây, xong thì 60 giây (nến đang chạy).
// Gateway chưa có route (404) hoặc lỗi -> dùng nến phút 30 phiên của /ta-intraday (khoảng 60 nến 4 giờ), giao diện nói rõ.
import { useMemo } from "react";
import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";
import type { IntradayBar } from "../lib/ta-command-center/TimeframeController";
import type { PriceBasis } from "./useTaSeries";
import { MAX_INTRADAY_SESSIONS, useTaIntraday } from "./useTaIntraday";

export interface TaHoursDoc {
  priceBasis: PriceBasis; bars: IntradayBar[]; sessions: number;
  backfill: { done: boolean; from: string; target: string; paused: boolean };
  live: boolean; stale: boolean;
}
const COLS = "date,open,high,low,close,volume";
/** Đọc phản hồi (không tin dữ liệu): sai dạng -> ném lỗi để dùng đường dự phòng. */
export function parseTaHours(body: unknown): TaHoursDoc {
  const b = body as { cols?: unknown; rows?: unknown; priceBasis?: PriceBasis; sessions?: number; backfill?: Partial<TaHoursDoc["backfill"]>; provenance?: { live?: boolean; stale?: boolean } } | null;
  if (!b || !Array.isArray(b.cols) || b.cols.join(",") !== COLS || !Array.isArray(b.rows)) throw new Error("Dữ liệu nến giờ không hợp lệ.");
  const bars = (b.rows as [string, number, number, number, number, number][])
    .filter((r) => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}T\d{2}:/.test(String(r[0])) && r.slice(1, 5).every((v) => Number.isFinite(v) && (v as number) > 0))
    .map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume: Number(volume) || 0 }));
  return {
    priceBasis: b.priceBasis ?? "NOMINAL_UNADJUSTED", bars, sessions: Number(b.sessions) || 0,
    backfill: { done: b.backfill?.done === true, from: String(b.backfill?.from ?? ""), target: String(b.backfill?.target ?? ""), paused: b.backfill?.paused === true },
    live: b.provenance?.live === true, stale: b.provenance?.stale === true,
  };
}
const fetcher = async (url: string) => {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string })?.error ?? `API lỗi ${res.status}`);
  return parseTaHours(body);
};

export interface TaHours { bars: IntradayBar[]; sessions: number; live: boolean; isLoading: boolean; error: string | null; /** Câu nói thật về độ dài lịch sử; null = đủ. */ note: string | null; fallback: boolean }
const NONE: IntradayBar[] = [];
const vnDate = (d: string) => d.split("-").reverse().join("/");

export function useTaHours(ticker: string | null, enabled: boolean): TaHours {
  const url = ticker && enabled && isMarketGatewayEnabled() ? marketUrl("/api/market/ta-hours", { ticker }) : null;
  const { data, error, isLoading } = useSWR<TaHoursDoc>(url, fetcher, {
    revalidateOnFocus: false, dedupingInterval: 10_000, shouldRetryOnError: false,
    refreshInterval: (d) => (d && !d.backfill.done && !d.backfill.paused ? 15_000 : 60_000),
  });
  const fallback = enabled && !data && (Boolean(error) || !isMarketGatewayEnabled());
  const minutes = useTaIntraday(ticker, fallback, MAX_INTRADAY_SESSIONS);
  return useMemo<TaHours>(() => {
    if (data) {
      const note = data.stale ? "Chưa lấy được nến mới, đang dùng bản đã lưu"
        : data.priceBasis !== "ADJUSTED_CUMULATIVE" && data.priceBasis !== "INDEX_POINTS" ? "Nến 4 giờ là giá CHƯA điều chỉnh đủ, có thể lệch với khung Ngày"
        : data.backfill.done ? null
        : data.backfill.paused ? `Nguồn đang lỗi, lịch sử mới có từ ${vnDate(data.backfill.from)}`
        : `Đang tải thêm lịch sử, đã có từ ${vnDate(data.backfill.from)}`;
      return { bars: data.bars, sessions: data.sessions, live: data.live, isLoading: false, error: null, note, fallback: false };
    }
    if (!fallback) return { bars: NONE, sessions: 0, live: false, isLoading: Boolean(url) && isLoading, error: null, note: null, fallback: false };
    return { bars: minutes.bars, sessions: minutes.sessions.length, live: minutes.live, isLoading: minutes.isLoading, error: minutes.error,
      note: minutes.bars.length ? `Mới có ${minutes.sessions.length} phiên gần nhất` : null, fallback: true };
  }, [data, fallback, url, isLoading, minutes.bars, minutes.sessions, minutes.live, minutes.isLoading, minutes.error]);
}
