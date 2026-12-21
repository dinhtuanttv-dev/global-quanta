// T-129: gọi /api/brain/suggest trên Gateway — đề xuất chờ duyệt (AI chỉ hỏi) và công tắc từng loại tin. Chỉ chủ dự án, của chính mình.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export interface Suggestion { id: string; kind: "them-theo-doi"; ticker: string; at: string; status: "pending" | "approved" | "dismissed"; questionVi: string; reasonVi: string; decidedAt?: string }
export interface BrainPref { key: string; labelVi: string; group: "ban-tin" | "theo-doi" | "de-xuat"; on: boolean }
export interface SuggestDoc { items: Suggestion[]; prefs: BrainPref[] }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để xem đề xuất.", 401, {});
  const res = await fetch(marketUrl(path), { cache: "no-store", signal: AbortSignal.timeout(15_000), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const getSuggest = () => call<SuggestDoc>("/api/brain/suggest");
export const decideSuggest = (id: string, decision: "approved" | "dismissed") => call<{ ok: boolean; item: Suggestion }>("/api/brain/suggest/decide", { method: "POST", body: JSON.stringify({ id, decision }) });
export const setBrainPrefs = (changes: Record<string, boolean>) => call<{ prefs: BrainPref[] }>("/api/brain/suggest/prefs", { method: "POST", body: JSON.stringify({ changes }) });
