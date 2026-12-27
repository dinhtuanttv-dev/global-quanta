// Lọc ngành (L4) — dữ liệu xoay vòng ngành: RRG tuần ICB (Gateway), phân ngành mã -> ICB (Gateway), sổ theo dõi tín hiệu.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import type { GatewaySectorRrgDoc, SectorLadderDoc, SectorTrackingSummary } from "../lib/locnganh/types";
import { projectApiBase } from "../lib/projectApiBase";

const API_BASE = projectApiBase();
const get = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error((b as { error?: string }).error || `Lỗi ${r.status}`); }
  return r.json();
};
const OPTS = { revalidateOnFocus: false, dedupingInterval: 10 * 60_000 };

export function useSectorRrg() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<GatewaySectorRrgDoc>(marketUrl("/api/market/sectors/rrg"), get, {
    ...OPTS, refreshInterval: 5 * 60_000, keepPreviousData: true, shouldRetryOnError: false,
  });
  return { data, error: error as Error | undefined, isLoading, isValidating, refresh: mutate };
}

/** Thang kỳ hạn ngành: dùng chung cho tab Phân tích ngành và Tổng quan. */
export function useSectorLadder() {
  const { data, error } = useSWR<SectorLadderDoc>(marketUrl("/api/market/sectors/ladder"), get, { ...OPTS, refreshInterval: 5 * 60_000, keepPreviousData: true, shouldRetryOnError: false });
  return { data, error: error as Error | undefined };
}

export function useSectorTaxonomy() {
  const { data } = useSWR<{ symbols: Record<string, { l1?: string; l2?: string; l3?: string }> }>(marketUrl("/api/market/sectors/taxonomy"), get, { ...OPTS, dedupingInterval: 60 * 60_000 });
  return data?.symbols ?? null;
}

/** Sổ theo dõi tín hiệu ngành thực tế (Project A /api/locnganh/signal-tracking). */
export function useSectorTracking() {
  const { data, error } = useSWR<SectorTrackingSummary>(`${API_BASE}/api/locnganh/signal-tracking`, get, OPTS);
  return { data, error: error as Error | undefined };
}
