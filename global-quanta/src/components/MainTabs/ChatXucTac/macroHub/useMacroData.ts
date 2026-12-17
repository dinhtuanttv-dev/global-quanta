// T41-2: một chỗ khai báo hai khoá SWR của Tổng quan ("macro-pulse", "macro-live") — MacroPulse và MacroStatus dùng chung nên
// khoá + fetcher + tuỳ chọn luôn khớp (SWR gộp yêu cầu, không gọi thêm). Không đổi tham số so với trước (tail 25, 30/15 phút).
import useSWR from "swr";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import type { MacroLiveResponse, MacroSeriesResponse } from "./macroHubData";

export function useMacroSeries() {
  return useSWR<MacroSeriesResponse>(["macro-pulse"], () => fetchMarketJson<MacroSeriesResponse>("/api/macro/series", { tail: 25 }), {
    revalidateOnFocus: false, dedupingInterval: 5 * 60_000, refreshInterval: 30 * 60_000, keepPreviousData: true,
  });
}

export function useMacroLive() {
  return useSWR<MacroLiveResponse>(["macro-live"], () => fetchMarketJson<MacroLiveResponse>("/api/macro/live"), {
    revalidateOnFocus: false, dedupingInterval: 5 * 60_000, refreshInterval: 15 * 60_000, keepPreviousData: true,
  });
}
