// SN-PIN (FEATURE_SN_PIN) — ghim 1 mô hình Smart Note / mã lên chart. Phần thuần: dạng ghim, làm sạch, gộp thao tác khi đồng bộ xung đột.
// Dạng khớp backend/src/market/watchlists/userNotePins.js. Chỉ lưu khoá tham chiếu; mô hình mới nhất lấy theo id từ /pattern-notes.
import type { NoteModel, NoteSource } from "../../../hooks/usePatternNotes";

export interface NotePin { id: string; source: NoteSource; timeframe: "D" | "W"; title: string; pinnedAt: string | null }
export type NotePins = Record<string, NotePin>;
/** Thao tác chưa đồng bộ: ghim (pin) hoặc bỏ ghim (null) cho một mã. */
export interface PinOp { sym: string; pin: NotePin | null }

const SOURCES = new Set<string>(["patterns", "camslim", "ihs", "base-breakout", "sepa", "convergence"]);
const SYM_RE = /^[A-Z0-9]{2,10}$/;
// eslint-disable-next-line no-control-regex
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

export function pinOf(m: NoteModel, now = new Date()): NotePin {
  return { id: m.id, source: m.source, timeframe: m.timeframe === "W" ? "W" : "D", title: text(m.title, 80) || m.id, pinnedAt: now.toISOString() };
}

export function sanitizePin(raw: unknown): NotePin | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 160);
  if (!id || !SOURCES.has(String(r.source)) || (r.timeframe !== "D" && r.timeframe !== "W")) return null;
  return { id, source: r.source as NoteSource, timeframe: r.timeframe, title: text(r.title, 80) || id, pinnedAt: typeof r.pinnedAt === "string" ? r.pinnedAt : null };
}

export function sanitizePins(raw: unknown): NotePins {
  const out: NotePins = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const sym = k.toUpperCase(), pin = sanitizePin(v);
    if (SYM_RE.test(sym) && pin) out[sym] = pin;
  }
  return out;
}

/** Áp thao tác lên một bản ghim (bản máy chủ khi gộp 409): thao tác sau cùng của mỗi mã thắng. */
export function applyOps(base: NotePins, ops: PinOp[]): NotePins {
  const out: NotePins = { ...base };
  for (const op of ops) {
    const sym = op.sym.toUpperCase();
    if (op.pin) out[sym] = op.pin; else delete out[sym];
  }
  return out;
}

/** Thêm thao tác: giữ một thao tác cuối cho mỗi mã (hàng đợi gọn). */
export function pushOp(ops: PinOp[], op: PinOp): PinOp[] {
  const sym = op.sym.toUpperCase();
  return [...ops.filter((o) => o.sym.toUpperCase() !== sym), { sym, pin: op.pin }];
}

/**
 * Quyết định khi mở chart một mã có ghim, sau khi /pattern-notes tải xong:
 * - "draw": mô hình còn, đúng khung chart -> vẽ;
 * - "other-tf": mô hình còn nhưng khác khung -> chỉ hiện chip để chuyển khung;
 * - "gone": lần quét mới (dữ liệu đọc được đủ) không còn mô hình -> tự bỏ ghim và báo;
 * - "wait": dữ liệu chưa chắc (đang tải / lỗi / nguồn của ghim báo lỗi đọc) -> chưa làm gì, KHÔNG bỏ ghim nhầm.
 */
export type PinDecision = { kind: "draw" | "other-tf"; model: NoteModel } | { kind: "gone" } | { kind: "wait" };
export function decidePin(pin: NotePin | null | undefined, doc: { models: NoteModel[]; dataAsOf: string | null; warnings?: string[] } | null, timeframe: string): PinDecision | null {
  if (!pin) return null;
  if (!doc || !doc.dataAsOf) return { kind: "wait" };
  const m = doc.models.find((x) => x.id === pin.id);
  if (m) return { kind: m.timeframe === timeframe ? "draw" : "other-tf", model: m };
  if ((doc.warnings?.length ?? 0) > 0) return { kind: "wait" };
  return { kind: "gone" };
}
