// T-106: gọi /api/brain/knowledge trên Gateway (Người học T-105, FEATURE_BRAIN_SCHOLAR). Chỉ chủ dự án (BRAIN_DOCS_OWNERS); người khác nhận 403.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export type CardKind = "khai-niem" | "dinh-nghia" | "quy-tac" | "cong-thuc" | "dieu-kien";
export interface KnowledgeCard { path: string; book: string; concept: string; kind: CardKind; statement: string; conditions: string | null; pages: number[]; status: string | null; createdAt: string | null }
export interface CardEdits { concept?: string; statement?: string; conditions?: string }
export const CARD_KIND_VI: Readonly<Record<CardKind, string>> = Object.freeze({ "khai-niem": "Khái niệm", "dinh-nghia": "Định nghĩa", "quy-tac": "Quy tắc", "cong-thuc": "Công thức", "dieu-kien": "Điều kiện áp dụng" });

const BASE = "/api/brain/knowledge";
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để duyệt thẻ kiến thức.", 401, {});
  const res = await fetch(marketUrl(BASE + path), { cache: "no-store", ...init, signal: init.signal ?? AbortSignal.timeout(15_000),
    headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}

export const listPendingCards = () => call<{ cards: KnowledgeCard[] }>("/pending");
export const approveCard = (path: string, edits: CardEdits = {}) => call<KnowledgeCard>("/approve", { method: "POST", body: JSON.stringify({ path, ...edits }) });
export const editCard = (path: string, edits: CardEdits) => call<KnowledgeCard>("/edit", { method: "POST", body: JSON.stringify({ path, ...edits }) });
export const rejectCard = (path: string) => call<{ path: string; removed: boolean }>("/reject", { method: "POST", body: JSON.stringify({ path }) });
