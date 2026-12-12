// @gq/quant-core · cycle3d v1.3 — lịch sử trạng thái theo tuần cho bảng 3D (tô màu quỹ đạo theo đồng thuận / từng trường phái) và hai lớp
// đánh dấu của biểu đồ: đỉnh đáy swing, lần đầu đồng thuận tăng / giảm.
// Nhân quả, không vẽ lại: trạng thái của tuần i tính bằng analyzeCycle3d trên chuỗi ngày cắt ở phiên ĐẦU TIÊN sau khi tuần i đóng
// (cùng điểm đánh giá với bảng kiểm định validate/panel.ts và job 15:50). Dữ liệu về sau không đổi được màu của tuần i.
// Chỉ MÔ TẢ: không có mục nào ở đây là tín hiệu mua bán.
import type { Bar } from "../math";
import { aggregate, closedIndex } from "../mtf3/series";
import { analyzeCong0, type Cong0Analysis } from "../cong0/analyze";
import type { Exchange } from "../cong0/types";
import { VOTERS, type CanonicalState, type EnsembleFlag, type EnsembleLabel, type School } from "./core/contract";
import { CYCLE3D_CONFIG, type Cycle3DConfig } from "./core/config";
import { analyzeCycle3d } from "./analyze";
import type { TrajPoint } from "./trajectory";

export interface WeekState {
  date: string;                                   // ngày nến tuần (trùng TrajPoint.date)
  asOf: string;                                   // phiên đánh giá: phiên đầu tiên sau khi tuần đóng
  votes: Partial<Record<School, CanonicalState>>; // trạng thái khung W của từng trường phái bỏ phiếu
  label: EnsembleLabel; majority: CanonicalState | null; k: number; n: number;
  flags: EnsembleFlag[];
}

export interface HistoryOpts { symbol: string; weeks?: number; cong0?: Cong0Analysis | null; exchange?: Exchange; cfg?: Cycle3DConfig; schools?: readonly School[] }

/** Trạng thái `weeks` tuần đã đóng gần nhất. Khoảng 3–4 ms mỗi tuần (đo 104 tuần ≈ 0,35 s trên chuỗi 760 phiên). */
/** Chỉ số tuần đầu tiên có điểm quỹ đạo với tham số mặc định (MA30, dốc 10 tuần): 30 − 1 + 10. */
const TRAJ_FIRST_W = 39;
/** Từng tuần một, theo thứ tự thời gian. Gateway dùng bản lặp này để nhường vòng lặp sự kiện giữa các tuần (mỗi tuần vài ms,
 *  cả 104 tuần ~0,3 s trên máy, chậm hơn nhiều lần trên Railway): API và luồng giá trực tiếp không bị chặn trong lúc tính. */
export function* cycle3dHistoryIter(daily: readonly Bar[], o: HistoryOpts): Generator<WeekState, void, void> {
  const weeks = o.weeks ?? 104, cfg = o.cfg ?? CYCLE3D_CONFIG;
  if (!daily.length) return;
  const d = daily as Bar[];
  const wk = aggregate(d, "W"), wIdx = closedIndex(d, wk, "W");
  // Phiên đầu tiên mà tuần i được coi là đã đóng.
  const first = new Map<number, number>();
  for (let t = 0; t < d.length; t++) if (wIdx[t] >= 0 && !first.has(wIdx[t])) first.set(wIdx[t], t);
  const last = wIdx[d.length - 1];
  if (last < 0) return;
  let c0: Cong0Analysis | null = o.cong0 ?? null;
  if (!c0) { try { c0 = analyzeCong0(d, { ma: o.symbol, exchange: o.exchange }); } catch { c0 = null; } }
  const schools = (o.schools ?? VOTERS).filter((s) => s !== "elliott");
  // Cùng cửa sổ với trajectory3d: bỏ tuần chưa đủ 40 nến tuần (MA30 + 10 tuần dốc), vì tuần đó không có điểm trên hình 3D.
  for (let i = Math.max(TRAJ_FIRST_W, last - weeks + 1); i <= last; i++) {
    const t = first.get(i);
    if (t == null) continue;
    const asOf = d[t].date.slice(0, 10);
    const rec = analyzeCycle3d({ symbol: o.symbol, daily: d, asOf, cong0: c0, exchange: o.exchange, cfg, runs: [], schools, evaluation: { skipHash: true, wOnly: true } });
    const votes: Partial<Record<School, CanonicalState>> = {};
    for (const v of rec.views.W) if (v.votes) votes[v.school] = v.state;
    const e = rec.ensemble;
    yield { date: wk[i].date.slice(0, 10), asOf, votes, label: e.label, majority: e.majority, k: e.k, n: e.n, flags: e.flags.slice() };
  }
}

export function cycle3dHistory(daily: readonly Bar[], o: HistoryOpts): WeekState[] {
  return [...cycle3dHistoryIter(daily, o)];
}

/** Trạng thái đồng thuận để tô màu: TANG / GIAM / TICH_LUY / PHAN_PHOI khi có đồng thuận (≥ 3 phiếu), LECH khi lệch ngược, còn lại KHONG_RO. */
export type ConsensusTone = CanonicalState | "LECH";
export const consensusTone = (w: Pick<WeekState, "label" | "majority"> | null | undefined): ConsensusTone =>
  !w ? "KHONG_RO" : w.label.startsWith("DONG_THUAN") && w.majority ? w.majority : w.label === "LECH_NGUOC" ? "LECH" : "KHONG_RO";

/** Khoảng cách tối thiểu giữa hai lần "đầu đồng thuận" cùng hướng, bằng COOLDOWN_W của bảng kiểm định (validate/events.ts). */
export const EVENT_COOLDOWN_W = 4;
export interface ConsensusEvent { i: number; date: string; t: "TANG" | "GIAM" }

/** Tuần đầu tiên có đồng thuận tăng (hoặc giảm) sau một tuần không có, cách lần trước cùng loại hơn 4 tuần. Chỉ dùng dữ liệu đến tuần đó. */
export function consensusEvents(h: readonly WeekState[]): ConsensusEvent[] {
  const dir = (w: WeekState | undefined) => (w && w.label.startsWith("DONG_THUAN") && (w.majority === "TANG" || w.majority === "GIAM") ? w.majority : null);
  const out: ConsensusEvent[] = [];
  const lastOf: Record<"TANG" | "GIAM", number> = { TANG: -Infinity, GIAM: -Infinity };
  // Bắt đầu từ tuần 1: tuần đầu cửa sổ không biết tuần trước nó (ngoài cửa sổ 104 tuần), nên không đánh dấu "lần đầu" ở đó.
  for (let i = 1; i < h.length; i++) {
    const now = dir(h[i]);
    if (!now || now === dir(h[i - 1])) continue;
    if (i - lastOf[now] <= EVENT_COOLDOWN_W) continue;
    lastOf[now] = i;
    out.push({ i, date: h[i].date, t: now });
  }
  return out;
}

export interface SwingPivot { i: number; t: "H" | "L"; v: number; conf: number }

/**
 * Đỉnh, đáy swing theo đảo chiều `thr` (mặc định 12%) trên giá cao / thấp của nến tuần. Đỉnh ở nến i chỉ được biết chắc ở nến `conf`
 * (khi giá đã rơi đủ thr từ đỉnh), nên đây là mốc đối chiếu nhìn lại, không phải tín hiệu. Bỏ qua nếu điểm thiếu cao / thấp.
 */
export function swingPivots(pts: readonly Pick<TrajPoint, "high" | "low" | "close">[], thr = 0.12): SwingPivot[] {
  const piv: SwingPivot[] = [];
  if (!pts.length || pts.some((p) => !(Number.isFinite(p.high) && Number.isFinite(p.low)))) return piv;
  const H = (i: number) => pts[i].high as number, L = (i: number) => pts[i].low as number;
  let dir = 0, hiI = 0, loI = 0, ext = 0, extI = 0;
  for (let i = 1; i < pts.length; i++) {
    if (dir === 0) { // chưa có hướng: chờ giá rời cực trị đầu tiên đủ thr
      if (H(i) > H(hiI)) hiI = i;
      if (L(i) < L(loI)) loI = i;
      if (hiI < i && L(i) < H(hiI) * (1 - thr)) { piv.push({ i: hiI, t: "H", v: H(hiI), conf: i }); dir = -1; ext = L(i); extI = i; }
      else if (loI < i && H(i) > L(loI) * (1 + thr)) { piv.push({ i: loI, t: "L", v: L(loI), conf: i }); dir = 1; ext = H(i); extI = i; }
    } else if (dir > 0) {
      if (H(i) >= ext) { ext = H(i); extI = i; }
      else if (L(i) < ext * (1 - thr)) { piv.push({ i: extI, t: "H", v: ext, conf: i }); dir = -1; ext = L(i); extI = i; }
    } else {
      if (L(i) <= ext) { ext = L(i); extI = i; }
      else if (H(i) > ext * (1 + thr)) { piv.push({ i: extI, t: "L", v: ext, conf: i }); dir = 1; ext = H(i); extI = i; }
    }
  }
  return piv;
}
