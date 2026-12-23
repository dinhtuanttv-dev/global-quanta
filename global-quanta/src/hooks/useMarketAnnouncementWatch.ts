import useSWR from "swr";
import type { MarketAnnouncementFinding } from "../types/catalyst";
import { projectApiBase } from "../lib/projectApiBase";

const API_BASE = projectApiBase();
const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function useMarketAnnouncementWatch() {
  const { data, isLoading } = useSWR<{ findings: MarketAnnouncementFinding[] }>(
    `${API_BASE}/api/catalysts/vn30-review-latest`,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 10 * 60 * 1000 }
  );
  return { findings: data?.findings ?? [], isLoading };
}
