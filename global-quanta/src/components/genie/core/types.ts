// Hợp đồng dữ liệu AI Thần đèn — khớp Gateway backend/src/market/genie/* (docs/than-den/02). KHÔNG có trường confidence (R5).
export type GenieState =
  | "dormant" | "summoning" | "idle" | "listening" | "thinking" | "speaking"
  | "granting" | "bullish" | "bearish" | "alert" | "returning" | "offline";

export const GENIE_STATES: readonly GenieState[] = ["dormant", "summoning", "idle", "listening", "thinking", "speaking", "granting", "bullish", "bearish", "alert", "returning", "offline"];

export type EvidenceKind = "evidence" | "exploratory" | "descriptive" | "heuristic" | "failed";
export const EVIDENCE_KINDS: readonly EvidenceKind[] = ["evidence", "exploratory", "descriptive", "heuristic", "failed"];
export interface WishSource { id: string; labelVi: string; kind: EvidenceKind }
export interface Wish {
  symbol: string; origin: "added" | "backToZone" | "inZone"; hlRank: number | null; cls: string | null; close: number | null;
  zone: { low: number; high: number; since: string | null } | null; stop: number | null; thesisVi: string; sources: WishSource[];
  keyRiskVi: string; riskKind: "legal" | "warning" | "stop"; stopGap: number | null; stopVi: string | null; warnings: string[];
}
export type WishStatus = "OK" | "LATE" | "NO_DOC" | "STALE" | "GUARD" | "NO_ZONE" | "ALL_BLOCKED";
export interface WishesDoc {
  version: string; status: WishStatus; date: string | null; builtAt?: string | null; reasonVi: string | null; disclaimer: string;
  label: string; labelKind: EvidenceKind; wishes: Wish[]; baseline: string[]; sessionsBehind?: number; cash: number | null;
  market: { source: string; regime: string | null; regimeVi: string | null; breadthAboveMa20Pct: number | null; guard: boolean } | null;
  ledgerLabelVi?: string | null;
}
export interface MoodInput { value: number | null; measureVi: string; [k: string]: unknown }
export interface MoodDoc {
  version: string; label: string; updatedAt: string; hue: number; turbulence: number; density: number; motion: number;
  state: "live" | "closed" | "offline"; inputs: { breadth: MoodInput & { advances: number | null; declines: number | null }; turbulence: MoodInput; density: MoodInput & { cutoff: string | null; deviationPct: number | null } };
}
export interface AskFocus { tab?: string; ticker?: string; panel?: "wishes" | "ledger" }
/**
 * Nguồn của câu trả lời. Bậc D (T-103) thêm: n (số trong [n] của câu), kind "note" (ghi chú / tài liệu / thẻ sách) hoặc "tab" (dữ liệu tab),
 * tab (tab mở được), path / heading / page / evidence (với ghi chú). Bản cũ chỉ có id, labelVi, asOf.
 */
export interface AskSource { id: string; labelVi: string; asOf: string | null; n?: number; kind?: "note" | "tab"; tab?: string | null; tool?: string; path?: string; heading?: string | null; page?: number | null; evidence?: string | null }
export interface AskAnswer { version: string; intent: string; text: string; focus: AskFocus | null; sources: AskSource[]; genieState: GenieState;
  /** Bậc D: model thực trả lời và số câu bước kiểm đã bỏ. */
  model?: string | null; dropped?: number;
  /** T-109: Gateway giữ bản đã kiểm của câu bậc D này để lưu vào Thu hoạch (chỉ khi FEATURE_BRAIN_HARVEST bật). */
  answerId?: string;
  /** Bậc trả lời từ Gateway (A quy tắc · B kho tri thức · B0 không đủ · C Gemini đã kiểm chứng · D trợ lý chủ dự án, T-103). Bản cũ không có. */
  tier?: "A" | "B" | "B0" | "C" | "D";
  /** Chat v2 (docs/than-den/07 §3): thẻ dữ liệu genie-card-1, chỉ có khi FEATURE_GENIE_CHAT_V2 bật. Đọc qua parseCards (core/cards.ts), không dùng thẳng. */
  cards?: unknown }
export interface LedgerHorizon { show?: boolean; n: number; sessions: number; meanExcessNet: number | null; tCluster: number | null; beat: number; vsBaseline: { sessions: number; meanDiff: number | null; t: number | null } }
export interface LedgerSummary { version: string; total: number; wishes: number; sessions?: number; horizons: Record<string, LedgerHorizon>; verdict: string; show: boolean; labelVi: string; methodVi: string }
export interface LedgerRow { id: string; ticker: string; session: string; results: Record<string, { excess: number; limitUp?: boolean } | undefined> }
export interface LedgerTarget { need: number; recordSessions: number; lastRecordSession: string | null; scoredOn: string | null }
export interface LedgerDoc {
  version: string; updatedAt: string | null; forwardFrom?: string;
  summary: LedgerSummary;
  recent: LedgerRow[];
  /** Lịch dự kiến sổ tiến — ƯỚC TÍNH theo lịch phiên, không phải kết quả. */
  schedule?: { perSession: number; recordedSessions: number; firstSession: string; show: LedgerTarget; verdict: LedgerTarget; noteVi: string } | null;
  /** WISH-r1h: hồi cứu, chỉ mô tả, không dùng cho phán quyết. */
  retro?: { version: string; builtAt: string | null; sessions: { date: string; status: string }[]; summary: LedgerSummary; recent: LedgerRow[] } | null;
}
