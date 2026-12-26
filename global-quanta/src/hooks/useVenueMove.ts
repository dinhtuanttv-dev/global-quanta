// T-251: mã có phải vừa chuyển HNX -> HOSE (28/12/2026) không. Một lượt đọc /price-limits dùng chung cho mọi mã, chỉ khi có mã HOSE
// mà chuỗi nến bắt đầu trước ngày chuyển. Lỗi mạng / chưa có số liệu -> null (hành vi như trước), SWR tự thử lại vài lần.
import { useMemo } from "react";
import useSWR from "swr";
import { fetchMarketJson } from "../services/marketDataClient";
import type { Venue } from "../lib/price-action/market.ts";
import { HNX_TO_HOSE, LAST_HNX_SESSIONS, moveOf, venuesFromLimits, type PriceLimitRow, type VenueMove } from "../lib/price-action/venueMove.ts";

export const VENUE_BEFORE_MOVE_KEY = `market-venue-before-${HNX_TO_HOSE.effective}`;

export async function loadVenuesBeforeMove(): Promise<Map<string, Venue>> {
  const read = async (date: string) => (await fetchMarketJson<{ limits?: PriceLimitRow[] }>(`/api/market/price-limits?date=${date}`))?.limits ?? [];
  const [last, prior] = await Promise.allSettled(LAST_HNX_SESSIONS.map(read));
  const sessions = [last, prior].flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const venues = venuesFromLimits(sessions);
  if (!venues.size) throw last.status === "rejected" ? last.reason : new Error("Chưa có giá trần / sàn của phiên cuối trên HNX");
  return venues;
}

export function useVenueMove(ticker: string, venue: Venue | null, firstDate: string | null): VenueMove | null {
  const need = venue === "HOSE" && firstDate != null && firstDate < HNX_TO_HOSE.effective;
  const { data } = useSWR<Map<string, Venue>>(need ? VENUE_BEFORE_MOVE_KEY : null, loadVenuesBeforeMove, { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: 3_600_000, errorRetryCount: 4 });
  return useMemo(() => (need ? moveOf(ticker, venue, data) : null), [need, ticker, venue, data]);
}
