// Elliott Pro v4 · EW1: lịch sử dài cho đếm sóng (Gateway GET /api/market/elliott/history).
//   VNINDEX: DNSE 2000-07 → 2017-08 + VNDirect 2017-08 → nay; cổ phiếu: VNDirect giá điều chỉnh từ 2013.
//   Nến Tuần / Tháng mang ngày của PHIÊN CUỐI kỳ (khác chart chính — chart chính gắn nến tuần vào Thứ Hai).
import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";
import type { OhlcvBar } from "../lib/ta-command-center/types";

export type ElliottHistoryTf = "D" | "W" | "M";
export interface ElliottHistorySource { source: string; from: string; to: string }
export interface ElliottHistory {
  symbol: string;
  tf: ElliottHistoryTf;
  asOf: string;
  fetchedAt: string;
  stale: boolean;
  sources: ElliottHistorySource[];
  gaps: { source: string; before?: string; reason: string }[];
  /** Ngày cuối của giai đoạn chỉ có giá đóng cửa (khớp lệnh định kỳ một giá, VNINDEX 2000–2006). */
  closeOnlyUntil: string | null;
  total: number;
  bars: OhlcvBar[];
}

type Raw = Omit<ElliottHistory, "bars"> & { cols: string[]; rows: [string, number, number, number, number, number][] };

export function parseElliottHistory(body: unknown): ElliottHistory {
  const b = body as Partial<Raw> | null;
  if (!b || !Array.isArray(b.rows) || !Array.isArray(b.cols) || b.cols.join(",") !== "date,open,high,low,close,volume") throw new Error("Dữ liệu lịch sử dài không hợp lệ.");
  const { rows, cols: _cols, ...rest } = b as Raw;
  void _cols;
  return { ...rest, bars: rows.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume })) };
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được lịch sử dài (HTTP ${res.status}).`);
  return parseElliottHistory(await res.json());
};

export function useElliottHistory(symbol: string | null, tf: ElliottHistoryTf) {
  const url = symbol && isMarketGatewayEnabled() ? marketUrl("/api/market/elliott/history", { symbol, tf }) : null;
  const { data, error, isLoading } = useSWR<ElliottHistory>(url, fetcher, { revalidateOnFocus: false, dedupingInterval: 10 * 60_000 });
  return { data: data ?? null, error: error as Error | undefined, isLoading, enabled: url != null };
}
