import { positive } from "./geometry";
import type { Frame, Period } from "./series";
import { discontinuous, type Bar } from "./series";
import { closeInstant, evaluateLive, type LiveResult, type LiveState } from "./ledger";

export type Evidence = "channel" | "zone" | "rsi";
export function verdict(invalid: boolean, inputs: Partial<Record<Evidence, boolean | null>>, excluded: Evidence[]) {
  if (invalid) return "Sai luật";
  const required = (["zone", "channel"] as const).map((key) => (excluded.includes(key) ? null : inputs[key]));
  if (required.includes(false)) return "Chưa đạt";
  if (required.some((v) => v == null)) return "Thiếu căn cứ";
  return "Đạt điều kiện mô phỏng";
}
export interface Revision {
  id: string;
  parent: string | null;
  created: string;
  lock: string;
  expires: number;
  frame: Frame;
  symbol: string;
  branch: string;
  level: number;
  side: 1 | -1;
  reason: string;
  fingerprint: string;
  policy: string;
  invalid: number | null;
  /** Giá đóng cửa các phiên cuối trước lúc khoá, để quy đổi ngưỡng khi giá điều chỉnh đổi gốc. */
  basis?: { date: string; close: number }[];
}
// Số phiên thiếu KHÔNG nằm trong dấu này: nó đổi theo lúc lịch VNINDEX tải xong, không phải theo giá.
// Local identity for detecting changes to the series prefix. Not an authentication token.
export function fingerprint(rows: Period[]) {
  let h = 2166136261;
  for (const b of rows) {
    const line = [b.date, b.open, b.high, b.low, b.close, b.closeOnly].join("|") + ";";
    for (let i = 0; i < line.length; i++) h = Math.imul(h ^ line.charCodeAt(i), 16777619);
  }
  return rows.length + "-" + (h >>> 0).toString(36);
}
export function readJournal(raw: string, symbol: string) {
  const parsed: unknown = JSON.parse(raw);
  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (r: Revision) =>
        r &&
        r.symbol === symbol &&
        positive(r.level) &&
        (r.side === 1 || r.side === -1) &&
        ["M", "W", "D"].includes(r.frame) &&
        Number.isInteger(r.expires) &&
        r.expires > 0 &&
        (r.invalid === null || positive(r.invalid)) &&
        [r.id, r.created, r.lock, r.branch, r.reason, r.policy, r.fingerprint].every((x) => typeof x === "string"),
    )
  )
    throw Error("Sổ cục bộ không hợp lệ");
  return parsed as Revision[];
}
export const LIVE_TEXT: Record<LiveState, string> = {
  WAITING: "Đang chờ",
  ABOVE_AT_LOCK: "Đã vượt khi khóa · chờ cắt mới",
  CROSSED: "Đã cắt",
  INVALID: "Vô hiệu",
  EXPIRED: "Hết hạn",
  MISSING: "Thiếu dữ liệu",
  BASIS_CHANGED: "Giá đổi gốc không đều · cần xem lại",
};
export const liveText = (r: Pick<LiveResult, "state" | "period" | "factor">) =>
  LIVE_TEXT[r.state] + (r.period ? " · " + r.period : "") + (r.factor !== 1 ? " · đã quy đổi giá" : "");
export function assess(r: Revision, rows: Period[], daily: readonly Bar[] = []) {
  if (r.basis?.length && daily.length) {
    // Mô phỏng: coi như khoá ngay khi kỳ khoá đóng cửa, chỉ chấm các kỳ sau.
    const frozenAt = new Date(closeInstant(r.lock)).toISOString();
    return liveText(evaluateLive({ ...r, basis: r.basis, frozenAt }, rows, daily));
  }
  const start = rows.findIndex((x) => x.date === r.lock);
  if (start < 0 || fingerprint(rows.slice(0, start + 1)) !== r.fingerprint) return "Khác dữ liệu lúc khóa";
  const s = r.side;
  for (let i = start + 1; i < rows.length; i++) {
    const bar = rows[i];
    if (discontinuous(rows, i, r.frame) || bar.closeOnly) return "Thiếu dữ liệu";
    if (r.invalid != null && s * ((s === 1 ? bar.low : bar.high) - r.invalid) <= 0) return "Vô hiệu · " + bar.date;
    if (s * (bar.close - r.level) > 0 && s * (rows[i - 1].close - r.level) <= 0) return "Đã cắt · " + bar.date;
    if (i - start >= r.expires) return "Hết hạn · " + bar.date;
  }
  return s * (rows[start].close - r.level) > 0 ? "Đã vượt khi khóa · chờ cắt mới" : "Đang chờ";
}
