// T-133: gọi /api/brain/rulebook trên Gateway — sổ tay quy tắc cá nhân chờ bạn duyệt. Chỉ chủ dự án, của chính mình.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export type RuleKind = "giao-dich" | "tra-loi" | "dieu-uoc";
export interface MyRule { key: string; kind: RuleKind; ruleVi: string; approvedAt: string }
export interface RuleProposal { key: string; kind: RuleKind; ruleVi: string; evidenceVi: string }
export interface RulebookDoc { rules: MyRule[]; proposals: RuleProposal[]; journal?: "ok" | "locked" | "none"; closedTrades?: number | null }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để mở sổ tay.", 401, {});
  const res = await fetch(marketUrl(`/api/brain/rulebook${path}`), { cache: "no-store", signal: AbortSignal.timeout(20_000), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const getRulebook = () => call<RulebookDoc>("");
/** Rút đề xuất; journalToken: mã mở khoá Nhật ký (khi Nhật ký đang mở trên trang này). */
export const proposeRules = (journalToken: string | null) => call<RulebookDoc>("/propose", { method: "POST", headers: journalToken ? { "x-journal-token": journalToken } : {} });
export const decideRule = (p: { key: string; kind: RuleKind; ruleVi: string; decision: "approved" | "dismissed" }) => call<{ ok: boolean; rules?: MyRule[] }>("/decide", { method: "POST", body: JSON.stringify(p) });
export const removeRule = (key: string) => call<{ ok: boolean; rules: MyRule[] }>("/remove", { method: "POST", body: JSON.stringify({ key }) });
