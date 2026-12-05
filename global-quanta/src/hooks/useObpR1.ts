import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";

/** Kết quả kiểm định OBP-r1 (chạy một lần trên Gateway, docs/smc-ob-probability/01 §9). */
export interface ObpR1Summary {
  status: "DONE" | "PENDING";
  pass: boolean | null;
  n: number | null;
  holdRate: number | null;
  skill: number | null;
  calibB: number | null;
  tickers: number | null;
  runAt: string | null;
}

const fetcher = (url: string) => fetch(url).then(async (res) => {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? `API lỗi ${res.status}`);
  return body as Record<string, unknown>;
});

export function summarizeObpR1(raw: Record<string, unknown> | null | undefined): ObpR1Summary | null {
  if (!raw) return null;
  if (raw.status === "PENDING" || !raw.verdict) return { status: "PENDING", pass: null, n: null, holdRate: null, skill: null, calibB: null, tickers: null, runAt: null };
  const v = raw.verdict as { pass?: boolean; n?: number; holdRate?: number | null; skill?: number | null; calib?: { b?: number } | null };
  const d = raw.data as { tickers?: number } | undefined;
  return {
    status: "DONE", pass: Boolean(v.pass), n: v.n ?? null, holdRate: v.holdRate ?? null, skill: v.skill ?? null,
    calibB: v.calib?.b ?? null, tickers: d?.tickers ?? null, runAt: typeof raw.runAt === "string" ? raw.runAt : null,
  };
}

/** Chỉ tải khi bật thẻ Thống kê OB; kết quả không đổi (chạy một lần) nên không làm mới. */
export function useObpR1(enabled: boolean) {
  const url = enabled && isMarketGatewayEnabled() ? marketUrl("/api/market/research/obp-r1", {}) : null;
  const { data, error } = useSWR(url, fetcher, { revalidateOnFocus: false, dedupingInterval: 3_600_000 });
  return { summary: summarizeObpR1(data), error: error ? String((error as Error).message ?? error) : null };
}
