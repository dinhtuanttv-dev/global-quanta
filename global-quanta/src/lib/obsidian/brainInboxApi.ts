// T-126: gọi /api/brain/inbox trên Gateway — hộp thư của nhà phân tích theo lịch (bản tin + sự kiện theo dõi). Chỉ chủ dự án, hộp của chính mình.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export interface InboxSource { n: number; labelVi: string; asOf?: string | null; tab?: string | null }
export interface InboxItem { id: string; kind: "brief" | "watch"; at: string; titleVi: string; textVi: string; explainVi?: string | null; ticker?: string | null; rule?: string; path?: string; sources?: InboxSource[]; read: boolean }
export interface InboxDoc { unread: number; items: InboxItem[]; status: { telegram: boolean } }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để xem hộp thư.", 401, {});
  const res = await fetch(marketUrl(path), { cache: "no-store", signal: AbortSignal.timeout(15_000), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const getInbox = (limit = 50) => call<InboxDoc>(`/api/brain/inbox?limit=${limit}`);
export const markInboxRead = (ids: string[] | "all") => call<{ marked: number }>("/api/brain/inbox/read", { method: "POST", body: JSON.stringify(ids === "all" ? { all: true } : { ids }) });
