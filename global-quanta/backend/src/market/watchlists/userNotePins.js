// SN-PIN (25/12/2026, FEATURE_SN_PIN) — mô hình Smart Note người dùng ghim lên chart, THEO TÀI KHOẢN: mỗi mã tối đa 1 mô hình.
// Chỉ lưu khoá tham chiếu (id mô hình + khung + tên để hiển thị), không lưu hình — lần mở chart sau Gateway trả mô hình mới nhất theo id;
// mô hình không còn trong lần quét thì giao diện tự bỏ ghim. Bảng chỉ ở kho cục bộ Railway (localFirstStore.isLocalOnlyTable).
// Không tin dữ liệu vào: chỉ nhận trường đã biết, ≤ 300 mã, ≤ 128KB. Đồng bộ có phiên bản máy chủ (revision.js): baseUpdatedAt khác -> 409.
import { assertBaseRevision, nextRevision } from "./revision.js";

export const NOTE_PINS_TABLE = "market_user_note_pins";
export const NOTE_PINS_SCHEMA = 1;
const MAX_PINS = 300;
const MAX_BYTES = 128 * 1024; // 300 ghim × ~400 byte (id 160 + tên 80 ký tự có dấu)
const SOURCES = new Set(["patterns", "camslim", "ihs", "base-breakout", "sepa", "convergence"]);
const SYM_RE = /^[A-Z0-9]{2,10}$/;
const text = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

function badRequest(message) { const e = new Error(message); e.statusCode = 400; return e; }

/** Một ghim hợp lệ hoặc null. */
export function sanitizePin(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = text(raw.id, 160);
  if (!id || !SOURCES.has(raw.source) || (raw.timeframe !== "D" && raw.timeframe !== "W")) return null;
  const pinnedAt = typeof raw.pinnedAt === "string" && Number.isFinite(Date.parse(raw.pinnedAt)) ? new Date(Date.parse(raw.pinnedAt)).toISOString() : null;
  // T-237: ngày cuối mô hình (phân biệt hai mô hình cùng khoá) và phiên đầu tiên không còn thấy (ghim chờ, không bỏ ngay).
  const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const end = day(raw.end), missingSince = day(raw.missingSince);
  return { id, source: raw.source, timeframe: raw.timeframe, title: text(raw.title, 80) || id, pinnedAt, ...(end ? { end } : {}), ...(missingSince ? { missingSince } : {}) };
}

/** Chuẩn hoá tài liệu ghim: { schemaVersion, pins: { MÃ: ghim } }. */
export function sanitizeNotePins(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw badRequest("Thiếu dữ liệu ghim.");
  const src = raw.pins && typeof raw.pins === "object" && !Array.isArray(raw.pins) ? raw.pins : {};
  const pins = {};
  let n = 0;
  for (const [k, v] of Object.entries(src)) {
    const sym = String(k).toUpperCase();
    if (!SYM_RE.test(sym)) continue;
    const pin = sanitizePin(v);
    if (!pin) continue;
    pins[sym] = pin;
    if (++n >= MAX_PINS) break;
  }
  const out = { schemaVersion: NOTE_PINS_SCHEMA, pins };
  if (Buffer.byteLength(JSON.stringify(out)) > MAX_BYTES) throw badRequest("Dữ liệu ghim quá lớn (tối đa 128KB).");
  return out;
}

export async function getUserNotePins(store, userId) {
  const rows = await store.selectRows(NOTE_PINS_TABLE, { eq: { user_id: userId }, limit: 1 });
  const r = rows[0];
  return { pins: r?.doc?.pins ?? {}, updatedAt: r?.updated_at ?? null };
}

export async function saveUserNotePins(store, userId, body, now = new Date()) {
  const doc = sanitizeNotePins(body ?? {});
  const current = await getUserNotePins(store, userId);
  assertBaseRevision(body, current);
  const updatedAt = nextRevision(now, current.updatedAt);
  await store.upsertRows(NOTE_PINS_TABLE, [{ user_id: userId, doc, updated_at: updatedAt }], "user_id");
  return { pins: doc.pins, updatedAt };
}
