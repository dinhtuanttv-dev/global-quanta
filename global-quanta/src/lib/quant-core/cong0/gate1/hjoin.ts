// Cổng 1 · H-JOIN (mục 3.3, Q-22): nối LỊCH SỬ tín hiệu của các bộ lọc phần 2 với trạng thái Cổng 0 TẠI ĐÚNG NGÀY tín hiệu.
// Nguồn lịch sử có sẵn trên Gateway: sổ `market_signal_ledger` (signalTracking.js, ghi từ 09/10/2026) — SCR_CS_* (CAMSLIM),
// SCR_BB_* (Base Breakout), SCR_CV_BUY_* (Hợp lưu), SCR_SEPA_* (SEPA), SCR_PAT_BUY / SCR_PAT_W_BUY (Pattern Scanner).
// Golden SEPA và AI Chart Vision không ghi sổ: Golden không có lịch sử, AI Chart Vision không ghép quy tắc (Q-15).
// H-JOIN-a = Hợp lưu − Thuận pha (giá trị của sự kiện Granville); H-JOIN-b = Thuận pha − Lệch (giá trị của pha). Cùng bộ lọc, cùng khoảng
// ngày, cùng giả dược (cùng mã, cùng năm) và phí như TC-1. Chỉ là giả thuyết phụ (BH chung); không đổi danh sách hay mức phù hợp (AC-29).
import type { Cong0Analysis } from "../analyze";
import type { Cong0Config } from "../config";
import { joinLabel, part1FromSummary, type FilterKey, type JoinLabel } from "../join";
import type { Obs } from "./stats";

/** Một tín hiệu phía MUA của bộ lọc phần 2 trong lịch sử. */
export interface Part2Signal { ma: string; date: string; filter: FilterKey; signal: string }

/** Dòng sổ `market_signal_ledger` tối thiểu (tên cột như bảng). */
export interface LedgerRow { symbol: string; signal_date: string; signal: string; direction?: number | null }

/** Tiền tố mã tín hiệu -> khóa bộ lọc (theo signalTracking.js). Phía bán (SCR_CV_SELL_*, SCR_PAT_*SELL) không ghép: phần 2 ghép bảng mua. */
export const LEDGER_PREFIX: readonly (readonly [string, FilterKey])[] = [
  ["SCR_CS_", "camslim"], ["SCR_BB_", "base-breakout"], ["SCR_CV_BUY_", "convergence"], ["SCR_SEPA_", "sepa"],
  ["SCR_PAT_BUY", "pattern"], ["SCR_PAT_W_BUY", "pattern"],
];

export function filterOfSignal(signal: string, direction?: number | null): FilterKey | null {
  if (direction != null && direction < 0) return null;
  const hit = LEDGER_PREFIX.find(([p]) => signal.startsWith(p));
  return hit ? hit[1] : null;
}

/** Dòng sổ -> tín hiệu phần 2 (bỏ phía bán, mã tín hiệu lạ, dòng thiếu ngày). */
export function part2FromLedger(rows: readonly LedgerRow[]): Part2Signal[] {
  const out: Part2Signal[] = [];
  for (const r of rows) {
    const f = filterOfSignal(String(r.signal ?? ""), r.direction);
    if (!f || !r.symbol || !r.signal_date) continue;
    out.push({ ma: String(r.symbol).toUpperCase(), date: String(r.signal_date).slice(0, 10), filter: f, signal: r.signal });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
}

export interface JoinObs extends Obs { ma: string; filter: FilterKey; label: JoinLabel; t: number }

/** Chỉ số phiên cuối cùng có ngày ≤ date (không nhìn trước); −1 nếu chưa có. */
function barAtOrBefore(dates: readonly string[], date: string): number {
  let lo = 0, hi = dates.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (dates[mid] <= date) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

/** Nhãn kết nối của MỘT tín hiệu phần 2 theo trạng thái Cổng 0 tại phiên t (summaryAt chỉ dùng dữ liệu ≤ t). */
export function joinLabelAt(a: Cong0Analysis, t: number, filter: FilterKey): JoinLabel | null {
  return joinLabel(filter, part1FromSummary(a.summaryAt(t)), true, null).label;
}

/**
 * Quan sát H-JOIN: mỗi tín hiệu phần 2 (sau khi bỏ tín hiệu lặp cùng mã · cùng bộ lọc trong COOLDOWN phiên — cùng quy ước với "sự kiện"
 * của Granville, đặt trước khi xem dữ liệu) -> nhãn kết nối tại ngày tín hiệu và giá trị = lợi nhuận vượt sau HORIZON trừ giả dược.
 * `valueOf(a, t)` do runGate1 cấp (cùng mô hình thực thi VN, phí và giả dược với TC-1); null = không mô phỏng được.
 */
export function hJoinObs(byMa: ReadonlyMap<string, Cong0Analysis>, hist: readonly Part2Signal[], cfg: Pick<Cong0Config, "COOLDOWN">,
  valueOf: (a: Cong0Analysis, t: number) => number | null): { obs: JoinObs[]; unmatched: number; repeats: number } {
  const obs: JoinObs[] = [];
  const lastT = new Map<string, number>();
  let unmatched = 0, repeats = 0;
  const datesOf = new Map<string, string[]>();
  for (const s of hist) {
    const a = byMa.get(s.ma);
    if (!a) { unmatched++; continue; }
    let dates = datesOf.get(s.ma);
    if (!dates) { dates = a.bars.map((b) => b.date.slice(0, 10)); datesOf.set(s.ma, dates); }
    const t = barAtOrBefore(dates, s.date);
    if (t < 0) { unmatched++; continue; }
    const key = `${s.ma}|${s.filter}`, prev = lastT.get(key);
    if (prev !== undefined && t - prev <= cfg.COOLDOWN) { repeats++; continue; }
    lastT.set(key, t);
    if (a.lowLiq[t]) continue; // vũ trụ tại thời điểm tín hiệu (QA-08), như TC-1
    const label = joinLabelAt(a, t, s.filter);
    if (label === null || label === "KHAC_NGAY" || label === "CHO_MO_HINH") continue;
    const v = valueOf(a, t);
    if (v === null || !Number.isFinite(v)) continue;
    obs.push({ ma: s.ma, filter: s.filter, label, t, date: dates[t], value: v });
  }
  return { obs, unmatched, repeats };
}
