// Gọi /api/genie/* trên Gateway. Điều ước và khói chỉ tải khi cần (T3): điều ước 1 lần sau khi trang rảnh (để ngọc báo có điều ước mới),
// khói chỉ khi sân khấu mở.
import useSWR, { mutate as mutateGlobal } from "swr";
import { fetchMarketJson, isMarketGatewayEnabled, marketUrl } from "../../services/marketDataClient";
import { currentUser, getAccessToken } from "../../services/api";
import type { AskAnswer, LedgerDoc, MoodDoc, WishesDoc } from "./core/types";
import type { GenieAlertDraft } from "./core/priceAlert";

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

/** T-108: chỉ khi bật brainAssistJournal và Nhật ký đang mở khoá trên trang này; tắt → hỏi y như cũ. */
/** T-120: mã cuộc hỏi cho nhớ hội thoại (8–64 ký tự A-Za-z0-9_-). Chỉ gửi khi bật brainAssistMemory. */
export function newConversationId(rand: () => number = Math.random): string {
  const t = Date.now().toString(36);
  let r = "";
  for (let i = 0; i < 12; i++) r += Math.floor(rand() * 36).toString(36);
  return `c-${t}-${r}`;
}

export async function askGenie(question: string, signal?: AbortSignal, { withJournal = false, conversationId = null }: { withJournal?: boolean; conversationId?: string | null } = {}): Promise<AskAnswer> {
  const auth = await authHeader();
  // Nạp mô-đun Nhật ký chỉ khi cần (công tắc tắt → không nạp gì thêm).
  const jt = withJournal && auth.authorization ? (await import("../../services/journalApi")).journalTokenForAsk() : null;
  const r = await fetch(marketUrl("/api/genie/ask"), { method: "POST", headers: { "content-type": "application/json", ...auth, ...(jt ? { "x-journal-token": jt } : {}) }, body: JSON.stringify(conversationId ? { question, conversationId } : { question }), signal });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof body?.error === "string" ? body.error : `Gateway trả HTTP ${r.status}`);
  return body as AskAnswer;
}

/** Ngọc báo "có điều ước mới": so ngày điều ước với ngày người dùng đã xem (lưu ở máy, T3). */
export const SEEN_KEY = "gq:genie:seen-wishes";
export function isNewWishes(doc: WishesDoc | undefined, seen: string | null): boolean {
  return Boolean(doc && doc.wishes.length && doc.date && doc.date !== seen);
}

// A5 (docs/than-den/07 C10): cảnh báo giá từ thẻ — CÙNG kho cảnh báo theo tài khoản với 🔔 Cảnh báo tab Kỹ thuật (/api/market/elliott/alerts).
// PUT thay cả danh sách, nên đọc danh sách MỚI NHẤT ngay trước khi ghi (không dùng bản đệm cũ) để không xoá cảnh báo vừa đặt ở nơi khác.
export type GenieAlertResult = "server" | "duplicate" | "full" | "login" | "error";
export const ALERT_RESULT_VI: Readonly<Record<Exclude<GenieAlertResult, "server">, string>> = Object.freeze({
  duplicate: "Cảnh báo này đã có trong 🔔 Cảnh báo.",
  full: "Đã đủ số cảnh báo tối đa của tài khoản. Xoá bớt ở 🔔 Cảnh báo tab Kỹ thuật.",
  login: "Cần đăng nhập: cảnh báo lưu theo tài khoản, máy chủ kiểm sau phiên.",
  error: "Chưa lưu được cảnh báo lúc này. Thử lại sau.",
});
/** Có đăng nhập không (để tắt nút kèm lý do trước khi người dùng gõ). */
export const canAlert = (): boolean => isMarketGatewayEnabled() && currentUser() != null;

interface StoredAlert { id: string; symbol: string; enabled: boolean; condition: unknown; [k: string]: unknown }
interface AlertsDoc { alerts: StoredAlert[]; maxAlerts?: number }
let alertSeq = 0;

export async function addGenieAlert(d: GenieAlertDraft): Promise<GenieAlertResult> {
  if (!isMarketGatewayEnabled()) return "error";
  const token = await getAccessToken().catch(() => null);
  if (!token) return "login";
  const auth = { authorization: `Bearer ${token}` };
  try {
    const cur = await fetchMarketJson<AlertsDoc>("/api/market/elliott/alerts", {}, { headers: auth });
    const same = (a: StoredAlert) => a.symbol === d.symbol && a.enabled && JSON.stringify(a.condition) === JSON.stringify(d.condition);
    if (cur.alerts.some(same)) return "duplicate";
    if (cur.alerts.length >= (cur.maxAlerts ?? 50)) return "full";
    const a = { id: `g${Date.now().toString(36)}${(alertSeq++ % 1296).toString(36)}`, symbol: d.symbol, timeframe: d.timeframe, kind: d.kind, label: d.label,
      condition: d.condition, source: "mine", channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240,
      createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 };
    const saved = await fetchMarketJson<AlertsDoc>("/api/market/elliott/alerts", {}, { method: "PUT", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ alerts: [...cur.alerts, a] }) });
    // Đồng bộ nút 🔔 Cảnh báo (cùng khoá SWR với useElliottAlerts) mà không tải lại.
    void mutateGlobal("elliott-alerts", saved, false);
    return saved.alerts.some(same) ? "server" : "error";
  } catch (e) {
    return (e as { status?: number })?.status === 401 ? "login" : "error";
  }
}
