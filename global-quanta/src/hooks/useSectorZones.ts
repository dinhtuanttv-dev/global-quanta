// Vùng giá ngành SZ-v1 (T-262, docs/nganh-vung-gia): chỉ tải khi Gateway bật FEATURE_SECTOR_ZONES.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import type { SectorZonesDoc } from "../lib/locnganh/zones";

const get = async (url: string): Promise<SectorZonesDoc> => {
  const r = await fetch(url);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error || `Lỗi ${r.status}`);
  return body as SectorZonesDoc;
};

export function useSectorZones(code: string, enabled: boolean) {
  const { data, error } = useSWR<SectorZonesDoc>(enabled ? marketUrl(`/api/market/sectors/${encodeURIComponent(code)}/zones`) : null, get,
    { revalidateOnFocus: false, dedupingInterval: 10 * 60_000, shouldRetryOnError: false });
  return { data, error: error as Error | undefined };
}
