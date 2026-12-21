// T-134: gọi /api/brain/improve trên Gateway — vòng tự cải thiện (câu kiểm cần chấm lại, bản sửa thẻ chờ duyệt). Chỉ chủ dự án.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export interface ToGrade { id: string; question: string; note: string | null; answer: string; at: string }
export interface CardFix { id: string; concept: string; book: string; oldStatement: string; newStatement: string; pages: number[]; reasonVi: string | null; note: string | null }
export interface ImproveReport { at: string; week: string; newChecks: number; asked: number; proposedFixes: number; openChecks: number; fixedChecks: number }
export interface ImproveDoc { report: ImproveReport | null; maxChecks: number; toGrade: ToGrade[]; fixes: CardFix[] }

async function call<T>(path: string, init: RequestInit = {}, ms = 20_000): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập.", 401, {});
  const res = await fetch(marketUrl(`/api/brain/improve${path}`), { cache: "no-store", signal: AbortSignal.timeout(ms), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const getImprove = () => call<ImproveDoc>("");
export const runImprove = () => call<ImproveReport>("/run", { method: "POST" }, 600_000);
export const gradeCheck = (id: string, verdict: "dung" | "sai") => call<{ ok: boolean; fixed: boolean }>("/grade", { method: "POST", body: JSON.stringify({ id, verdict }) });
export const decideFix = (id: string, decision: "approved" | "dismissed") => call<{ ok: boolean }>("/fix", { method: "POST", body: JSON.stringify({ id, decision }) });
