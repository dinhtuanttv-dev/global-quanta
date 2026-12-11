// Gọi /api/genie/* trên Gateway. Điều ước và khói chỉ tải khi cần (T3): điều ước 1 lần sau khi trang rảnh (để ngọc báo có điều ước mới),
// khói chỉ khi sân khấu mở.
import useSWR from "swr";
import { isMarketGatewayEnabled, marketUrl } from "../../services/marketDataClient";
import { getAccessToken } from "../../services/api";
import type { AskAnswer, LedgerDoc, MoodDoc, WishesDoc } from "./core/types";

const getJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Gateway trả HTTP ${r.status}`);
  return r.json() as Promise<T>;
};

export function useGenieWishes(enabled: boolean) {
  const on = enabled && isMarketGatewayEnabled();
  return useSWR<WishesDoc>(on ? marketUrl("/api/genie/wishes") : null, getJson, { revalidateOnFocus: false, dedupingInterval: 120_000, refreshInterval: 30 * 60_000, keepPreviousData: true });
}

export function useGenieMood(open: boolean) {
  const on = open && isMarketGatewayEnabled();
  return useSWR<MoodDoc>(on ? marketUrl("/api/genie/mood") : null, getJson, { refreshInterval: 5_000, dedupingInterval: 4_000, keepPreviousData: true, revalidateOnFocus: false });
}

export function useGenieLedger(open: boolean) {
  const on = open && isMarketGatewayEnabled();
  return useSWR<LedgerDoc>(on ? marketUrl("/api/genie/ledger") : null, getJson, { revalidateOnFocus: false, dedupingInterval: 600_000 });
}

/** Token đăng nhập nếu có (mở bậc C — R30). Lỗi / chưa đăng nhập → hỏi như khách, không chặn câu hỏi. */
async function authHeader(): Promise<Record<string, string>> {
  try { const t = await getAccessToken(); return t ? { authorization: `Bearer ${t}` } : {}; } catch { return {}; }
}

export async function askGenie(question: string, signal?: AbortSignal): Promise<AskAnswer> {
  const r = await fetch(marketUrl("/api/genie/ask"), { method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ question }), signal });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof body?.error === "string" ? body.error : `Gateway trả HTTP ${r.status}`);
  return body as AskAnswer;
}

/** Ngọc báo "có điều ước mới": so ngày điều ước với ngày người dùng đã xem (lưu ở máy, T3). */
export const SEEN_KEY = "gq:genie:seen-wishes";
export function isNewWishes(doc: WishesDoc | undefined, seen: string | null): boolean {
  return Boolean(doc && doc.wishes.length && doc.date && doc.date !== seen);
}
