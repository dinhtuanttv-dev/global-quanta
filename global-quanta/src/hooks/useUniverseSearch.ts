import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../services/marketDataClient";
import { projectApiBase } from "../lib/projectApiBase";

// PHUONG AN D: dung route /api/universe da co san o Project A (theo route
// table trong guide: "GET /api/universe - Danh sách mã + ngành (VN30+VN100)
// - Dùng cho autocomplete/tìm kiếm, nhẹ, không gọi Yahoo"). Route nay da
// duoc dung o cho khac trong Project B (src/services/api.ts ham
// loadUniverse()) nen cau truc response { tickers: [...] } DA DUOC XAC NHAN
// THAT qua code hien co, khong phai doan.

const API_BASE = projectApiBase();
const fetcher = (url: string) => fetch(url).then((r) => {
  if (!r.ok) throw new Error(`Loi ${r.status}`);
  return r.json();
});

export interface UniverseTicker {
  ticker: string;
  sector?: string;
  name?: string;
}

export function useUniverseSearch() {
  // Universe it thay doi trong ngay -> cache dai (30 phut), khop tinh than
  // "nhẹ, không gọi Yahoo" cua route nay trong guide.
  const url = isMarketGatewayEnabled() ? marketUrl("/api/market/universe") : `${API_BASE}/api/universe`;
  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 30 * 60 * 1000,
  });

  const universe: UniverseTicker[] = data?.tickers ?? [];

  return { universe, isLoading, error };
}
