// Trạng thái "Bản đồ" theo tài khoản + mã (cách đếm đang ghim, phương án chiếu). Một khoá SWR dùng chung cho thẻ Bản đồ, các thẻ khác và lớp chart.
import useSWR from "swr";
import { getAccessToken } from "../services/api";
import type { PinSnap } from "../lib/quant-core/elliott/v52/pin";
import { fetchMarketJson, isMarketGatewayEnabled } from "../services/marketDataClient";

export interface SavedProjection { id: string; countId: string; workStart: string; steps: { wave: string; form: string; price: number; ratio: number }[]; createdAt: string; visible: boolean; follow: boolean; note: string }
export interface UserMap { symbol: string; pins: string[]; projections: SavedProjection[]; /** EW-56: ảnh chụp cách đếm đang ghim; bản ghim cũ chỉ có id. */ snap?: PinSnap | null; updatedAt: string | null }

export async function authCall<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (!isMarketGatewayEnabled()) return null;
  const token = await getAccessToken().catch(() => null);
  if (!token) return null;
  return fetchMarketJson<T>(path, {}, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}) } });
}
/** ticker = null -> không tải. Chưa đăng nhập -> data = null. */
export const useElliottMapUser = (ticker: string | null) =>
  useSWR<UserMap | null>(ticker && isMarketGatewayEnabled() ? ["ew5-user", ticker] : null, () => authCall<UserMap>(`/api/market/elliott/map/library?symbol=${encodeURIComponent(ticker!)}`).catch(() => null), { revalidateOnFocus: false });
