// Nhật ký giao dịch — gọi Gateway /api/elite/journal/* (J3 + JK, 13/12/2026).
// Mã mở khoá Nhật ký CHỈ nằm trong bộ nhớ của trang (biến trong mô-đun này): không localStorage, không sessionStorage, không cookie.
// Tải lại trang, đóng tab, bấm Khoá, ẩn tab quá 5 phút hoặc Gateway báo hết phiên -> phải nhập lại mật khẩu Nhật ký.
import { AUTH_SIGNOUT_EVENT, getAccessToken } from "./api";
import { MarketApiError, fetchMarketJson } from "./marketDataClient";
import type { Fill, JournalSettings } from "../lib/quant-core/journal";
import type { FillInput } from "../lib/quant-core/journal/csv";
import type { EliteRisk } from "../lib/elite10/decisionTypes";

const BASE = "/api/elite/journal";
export const HIDDEN_LOCK_MS = 5 * 60_000;

export interface JournalStatus {
  available: boolean; passwordSet: boolean; lockedUntil: string | null; totp: boolean; recoveryLeft: number; kekMismatch: boolean;
  session: { idleMs: number; maxMs: number };
}
export interface JournalSession { token: string; expiresAt: string; maxAt: string; idleMs: number }
export interface EodReport {
  id: string; date: string; subject: string | null; createdAt: string;
  parsed: { date: string | null; summary: Record<string, number>; holdings: { ticker: string; values: number[] }[]; fills: { ticker: string; side: "B" | "S"; qty: number; price: number; date: string | null }[]; verified: boolean; parser: string };
}
export interface JournalEvent { at: string; type: string; ip: string | null; ua: string | null }
export interface SignalTagItem { ticker: string; buyDate: string; covered: boolean; signals: { signal: string; date: string; direction: number | null }[] }
export interface SignalTags { lookbackDays: number; ledgerFrom: string | null; items: SignalTagItem[] }
export interface ImportResult { added: number; duplicates: number; rejected: { index: number; reason: string }[]; rejectedCount: number }

let session: { token: string; expiresAt: number } | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
/** Hẹn giờ khoá đúng lúc Gateway hết phiên (10 phút không dùng, tối đa 2 giờ): màn hình không còn hiện lệnh khi bỏ máy. */
function armExpiry() {
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
  if (!session) return;
  const ms = session.expiresAt - Date.now();
  if (!(ms > 0)) { forgetJournalSession(); return; }
  expiryTimer = setTimeout(armExpiry, Math.min(ms, 2 ** 31 - 1));
}

/** Theo dõi trạng thái mở / khoá (React useSyncExternalStore). */
export function subscribeJournal(cb: () => void): () => void { listeners.add(cb); return () => { listeners.delete(cb); }; }
/** Có mã trong bộ nhớ. Hết hạn do Gateway quyết: lần gọi kế tiếp trả 401 journalLocked -> xoá mã -> giao diện về màn khoá. */
export const isJournalUnlocked = () => session !== null;
export const journalExpiresAt = () => session?.expiresAt ?? null;
/** T-108: mã mở khoá còn hạn (cho câu hỏi AI Thần đèn khi bật brainAssistJournal), hoặc null. Không lưu đi đâu khác. */
export function journalTokenForAsk(): string | null {
  if (session && Date.now() >= session.expiresAt) forgetJournalSession();
  return session?.token ?? null;
}
/** Xoá mã khỏi bộ nhớ ngay (không cần mạng). */
export function forgetJournalSession() {
  if (expiryTimer) { clearTimeout(expiryTimer); expiryTimer = null; }
  if (session) { session = null; emit(); }
}
function remember(s: { token: string; expiresAt: string }) { session = { token: s.token, expiresAt: Date.parse(s.expiresAt) }; emit(); armExpiry(); }
// Đăng xuất (hoặc đổi người dùng) trên cùng trang -> khoá Nhật ký ngay; trước đây mã phiên còn trong bộ nhớ nên người đăng nhập sau thấy Nhật ký đang mở.
if (typeof window !== "undefined") window.addEventListener(AUTH_SIGNOUT_EVENT, () => forgetJournalSession());

async function call<T>(path: string, { method = "GET", body, unlocked = true }: { method?: string; body?: unknown; unlocked?: boolean } = {}): Promise<T> {
  const access = await getAccessToken().catch(() => null);
  if (!access) throw new MarketApiError("Cần đăng nhập.", 401, {});
  const headers: Record<string, string> = { authorization: `Bearer ${access}`, "content-type": "application/json" };
  if (unlocked) {
    if (session && Date.now() >= session.expiresAt) forgetJournalSession();
    if (!session) throw new MarketApiError("Nhật ký đang khoá.", 401, { journalLocked: true });
    headers["x-journal-token"] = session.token;
  }
  try {
    const out = await fetchMarketJson<T & { sessionExpiresAt?: string }>(`${BASE}${path}`, {}, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (session && out && typeof out === "object" && typeof out.sessionExpiresAt === "string") { session.expiresAt = Date.parse(out.sessionExpiresAt); armExpiry(); }
    return out;
  } catch (e) {
    if (e instanceof MarketApiError && e.status === 401 && e.body?.journalLocked) forgetJournalSession();
    throw e;
  }
}

export const journalApi = {
  status: () => call<JournalStatus>("/status", { unlocked: false }),
  async setup(password: string) {
    const r = await call<JournalSession & { recoveryCodes: string[] }>("/setup", { method: "POST", body: { password }, unlocked: false });
    remember(r);
    return r.recoveryCodes;
  },
  async unlock(password: string, code?: string) {
    const r = await call<JournalSession>("/unlock", { method: "POST", body: { password, code: code || undefined }, unlocked: false });
    remember(r);
  },
  async recover(code: string, newPassword: string) {
    const r = await call<JournalSession & { recoveryLeft: number }>("/recover", { method: "POST", body: { code, newPassword }, unlocked: false });
    remember(r);
    return r.recoveryLeft;
  },
  async lock() {
    const token = session?.token;
    forgetJournalSession();
    if (!token) return;
    const access = await getAccessToken().catch(() => null);
    if (!access) return;
    await fetchMarketJson(`${BASE}/lock`, {}, { method: "POST", headers: { authorization: `Bearer ${access}`, "x-journal-token": token, "content-type": "application/json" } }).catch(() => undefined);
  },
  fills: async () => (await call<{ fills: Fill[] }>("/fills")).fills,
  importFills: (fills: FillInput[]) => call<ImportResult>("/fills/import", { method: "POST", body: { fills } }),
  updateFill: async (id: string, patch: Partial<Pick<Fill, "stop" | "setup" | "note" | "tags" | "fee" | "tax">>) => (await call<{ fill: Fill }>(`/fills/${encodeURIComponent(id)}`, { method: "PATCH", body: patch })).fill,
  deleteFill: (id: string) => call<{ ok: true }>(`/fills/${encodeURIComponent(id)}`, { method: "DELETE" }),
  settings: async () => (await call<{ settings: JournalSettings }>("/settings")).settings,
  saveSettings: async (settings: JournalSettings) => (await call<{ settings: JournalSettings }>("/settings", { method: "PUT", body: { settings } })).settings,
  eod: async () => (await call<{ reports: EodReport[] }>("/eod")).reports,
  deleteEod: (id: string) => call<{ ok: true }>(`/eod/${encodeURIComponent(id)}`, { method: "DELETE" }),
  events: async () => (await call<{ events: JournalEvent[] }>("/events")).events,
  changePassword: (currentPassword: string, newPassword: string) => call<{ ok: true }>("/password", { method: "POST", body: { currentPassword, newPassword } }),
  regenerateRecovery: async (password: string) => (await call<{ recoveryCodes: string[] }>("/recovery/regenerate", { method: "POST", body: { password } })).recoveryCodes,
  totpBegin: () => call<{ secret: string; uri: string }>("/totp/begin", { method: "POST", body: {} }),
  totpConfirm: (code: string) => call<{ ok: true }>("/totp/confirm", { method: "POST", body: { code } }),
  totpDisable: (password: string, code: string) => call<{ ok: true }>("/totp/disable", { method: "POST", body: { password, code } }),
  intakeStatus: () => call<{ active: boolean; createdAt?: string; lastUsedAt?: string | null; count?: number }>("/intake"),
  createIntakeKey: async () => (await call<{ key: string }>("/intake/key", { method: "POST", body: {} })).key,
  revokeIntakeKey: () => call<{ ok: true }>("/intake/key", { method: "DELETE" }),
  signals: (items: { ticker: string; buyDate: string }[]) => call<SignalTags>("/signals", { method: "POST", body: { items } }),
  risk: async (positions: { ticker: string; weight: number }[]) => (await call<{ risk: EliteRisk }>("/risk", { method: "POST", body: { positions } })).risk,
};

/** Thông báo lỗi dễ đọc (kèm thời điểm mở lại khi bị tạm khoá). */
export function journalErrorText(e: unknown): string {
  if (e instanceof MarketApiError) {
    if (e.status === 423 && typeof e.body?.lockedUntil === "string") {
      return `Nhật ký tạm khoá do nhập sai nhiều lần. Mở lại lúc ${new Date(e.body.lockedUntil).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.`;
    }
    if (e.status === 401 && typeof e.body?.attemptsLeft === "number") return `${e.message} Còn ${e.body.attemptsLeft} lần thử trước khi tạm khoá.`;
    if (e.status === 404 && e.body?.disabled) return "Nhật ký chưa bật trên Gateway.";
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
