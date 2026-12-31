// EW-51 — sổ giả thuyết dùng CHUNG cho web và Gateway (07-Do-ben §2–3). Hàm thuần: cùng dữ liệu thì cùng kết quả ở hai nơi.
//   Bản đã khoá không bao giờ sửa. Chỉ chấm kỳ ĐÓNG sau lúc khoá. Giá điều chỉnh đổi gốc (chia tách, cổ tức) thì quy đổi ngưỡng theo hệ số
//   đo được trên chính các phiên trước lúc khoá; hệ số không đều thì dừng chấm.
import { discontinuous, type Bar, type Frame, type Period } from "./series";

export const STUDY_51 = "ew51", RULES_51 = "ew51-rule-1";
export const CHANGE_REASONS = ["first", "evidence", "recount", "parameter", "data"] as const;
export type ChangeReason = (typeof CHANGE_REASONS)[number];
export interface LiveRevision {
  id: string; hypothesisId: string; revision: number; parentId: string | null;
  symbol: string; frame: Frame; side: 1 | -1; level: number; invalid: number | null; expires: number;
  branch: string; reason: string; changeReason: ChangeReason; policy: string;
  frozenAt: string; lock: string; snapshotId: string; basis: { date: string; close: number }[]; ruleVersion: string; runMode: "LIVE";
}
export type LiveState = "WAITING" | "ABOVE_AT_LOCK" | "CROSSED" | "INVALID" | "EXPIRED" | "MISSING" | "BASIS_CHANGED";
export interface LiveResult { state: LiveState; period: string | null; price: number | null; factor: number; level: number; invalid: number | null; waited: number }

/** Phiên VN đóng cửa 15:00 giờ VN = 08:00 UTC. */
export const closeInstant = (date: string) => Date.parse(`${date}T08:00:00Z`);

/** Hệ số đổi gốc giá giữa lúc khoá và nay; null = không đều hoặc mất phiên đối chiếu. */
export function basisFactor(basis: readonly { date: string; close: number }[], daily: readonly Bar[]): number | null {
  if (!basis.length) return null;
  const by = new Map(daily.map((b) => [b.date, b.close])), q: number[] = [];
  for (const b of basis) { const c = by.get(b.date); if (!(c && b.close > 0)) return null; q.push(c / b.close); }
  const f = q[q.length - 1];
  // 0,3%: sai số làm tròn của giá điều chỉnh; bước giá nhỏ nhất trên cổ phiếu thấp giá vẫn nằm trong mức này hoặc báo "đổi gốc" để người dùng xem.
  if (q.some((x) => Math.abs(x / f - 1) > 0.003)) return null;
  return Math.abs(f - 1) <= 0.0005 ? 1 : f;
}

export type Scorable = Pick<LiveRevision, "basis" | "level" | "invalid" | "side" | "lock" | "frozenAt" | "frame" | "expires">;
export function evaluateLive(r: Scorable, rows: readonly Period[], daily: readonly Bar[]): LiveResult {
  const f = basisFactor(r.basis, daily), base = { period: null, price: null, factor: f ?? 1, level: r.level * (f ?? 1), invalid: r.invalid == null ? null : r.invalid * (f ?? 1), waited: 0 };
  if (f == null) return { ...base, state: "BASIS_CHANGED" };
  const start = rows.findIndex((x) => x.first <= r.lock && r.lock <= x.date), s = r.side, frozen = Date.parse(r.frozenAt);
  if (start < 0) return { ...base, state: "MISSING" };
  let waited = 0, prev = rows[start].close, above = s * (prev - base.level) > 0;
  for (let i = start + 1; i < rows.length; i++) {
    const b = rows[i], at = { period: b.date, waited };
    if (b.provisional) break;
    if (discontinuous(rows as Period[], i, r.frame) || b.closeOnly) return { ...base, ...at, state: "MISSING" };
    // Kỳ đã đóng cửa trước lúc khoá là điều người dùng đã biết: chỉ cập nhật mốc so sánh, không chấm.
    if (closeInstant(b.date) <= frozen) { prev = b.close; above = s * (prev - base.level) > 0; continue; }
    waited++;
    // Tuần/tháng đang chạy lúc khoá: chỉ xét cực trị của các PHIÊN đóng cửa sau lúc khoá, không tính phần người dùng đã thấy.
    const after = daily.filter((d) => d.date >= b.first && d.date <= b.date && closeInstant(d.date) > frozen);
    const worst = after.length ? (s > 0 ? Math.min(...after.map((d) => d.low)) : Math.max(...after.map((d) => d.high))) : s > 0 ? b.low : b.high;
    if (base.invalid != null && s * (worst - base.invalid) <= 0) return { ...base, period: b.date, price: base.invalid, waited, state: "INVALID" };
    if (s * (b.close - base.level) > 0 && s * (prev - base.level) <= 0) return { ...base, period: b.date, price: b.close, waited, state: "CROSSED" };
    if (waited >= r.expires) return { ...base, period: b.date, price: b.close, waited, state: "EXPIRED" };
    prev = b.close;
  }
  return { ...base, waited, state: above ? "ABOVE_AT_LOCK" : "WAITING" };
}

/** Khoá chống trùng: mã chạy không tham gia, tập loại trừ được sắp và bỏ trùng. */
export const eventKey = (x: { study: string; hypothesis: string; revision: number; symbol: string; frame: string; mode: string; snapshot: string; exclude: readonly string[]; condition: string; type: string; period: string }) =>
  JSON.stringify([x.study, x.hypothesis, x.revision, x.symbol, x.frame, x.mode, x.snapshot, [...new Set(x.exclude)].sort(), x.condition, x.type, x.period]);

export type GateState = "INVALID" | "CONFIG_ERROR" | "FAIL" | "UNKNOWN" | "PASS";
export const gate = (hardFail: boolean, required: readonly (boolean | null)[]): GateState =>
  hardFail ? "INVALID" : !required.length ? "CONFIG_ERROR" : required.includes(false) ? "FAIL" : required.includes(null) ? "UNKNOWN" : "PASS";

/** Đồ thị phụ thuộc của lớp nghiên cứu. Loại một căn cứ thì mọi dẫn xuất của nó cũng mất. */
export const DEPENDS_51: Readonly<Record<string, readonly string[]>> = Object.freeze({
  channelAnchors: ["count"], channel: ["channelAnchors"], reentry: ["channel"], zoneLock: [], zone: ["zoneLock"], rsi: [], divergence: ["rsi"], target: ["count"], confluence: ["target"], count: [],
});
export function removeEvidence(excluded: readonly string[], deps: Readonly<Record<string, readonly string[]>> = DEPENDS_51): { removed: string[]; cycle: string[] | null } {
  const state = new Map<string, 1 | 2>(), stack: string[] = []; let cycle: string[] | null = null;
  const check = (k: string) => {
    if (cycle || state.get(k) === 2) return;
    if (state.get(k) === 1) { cycle = [...stack.slice(stack.indexOf(k)), k]; return; }
    state.set(k, 1); stack.push(k); for (const d of deps[k] ?? []) check(d); stack.pop(); state.set(k, 2);
  };
  Object.keys(deps).forEach(check);
  if (cycle) return { removed: [], cycle };
  const gone = new Set(excluded); let grew = true;
  while (grew) { grew = false; for (const [k, d] of Object.entries(deps)) if (!gone.has(k) && d.some((x) => gone.has(x))) { gone.add(k); grew = true; } }
  return { removed: [...gone].sort(), cycle: null };
}
