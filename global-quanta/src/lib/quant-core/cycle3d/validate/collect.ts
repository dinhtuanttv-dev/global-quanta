// @gq/quant-core · cycle3d v1.3 · kiểm định — gom quan sát của MỘT mã cho mọi giả thuyết (đặc tả 7.3). Thuần và tất định (hạt giống cố định).
// Gọi sau khi đã có bảng tuần (panel.ts) và groups. Kết quả nhẹ (vài trăm dòng mỗi mã) để gộp toàn rổ mà không giữ nến trong bộ nhớ.
import type { Cong0Analysis } from "../../cong0/analyze";
import type { Cong0Bar } from "../../cong0/types";
import { aggregate } from "../../mtf3/series";
import type { CanonicalState } from "../../phaseCore/canonical";
import { VOTERS, type School } from "../core/contract";
import { cong0BuyEvents, firstConsensus, majorWeeklyLows, rowAt, scoreAt, symbolCtx, type EvObs, type Variant } from "./events";
import type { ConsRow } from "./panel";

import { ENT_GRID } from "../core/config";
export { ENT_GRID };
export type RegimeLabel = "GIU" | "BO";

export interface PairedObs { date: string; d: number; filled: boolean }
export interface Ens2Obs extends EvObs { lech: boolean }
export interface Ens3Sym { ma: string; n: number; hits: number; pl: number; byStrength: { lo: number; n: number; hits: number; pl: number }[] }

export interface SymbolCollect {
  ma: string;
  ens1: Record<Variant, EvObs[]>;
  ens4: Record<Variant, EvObs[]>;
  ens2: Ens2Obs[];
  ens3: Ens3Sym;
  ent1: Record<string, PairedObs[]>;   // khóa "L|W|b"
  ent2: Record<string, PairedObs[]>;   // khóa "W"
  reg1: (EvObs & { regime: RegimeLabel })[];
  regMissing: number;
  coverage: { weeks: number; labels: Record<string, number>; huong: Record<string, number>; valid: Partial<Record<School, number>> };
  states: Partial<Record<School, CanonicalState[]>>;  // chuỗi trạng thái W (cho kappa)
  churn: { years: number; changes: number; cancelled: number };
}

/** Số tuần cuối chuỗi không chấm H-ENS-3 (đáy swing lớn cần vài tuần để xác nhận). */
export const CONFIRM_W = 8;
export const STRENGTH_BINS: readonly number[] = [0, 0.65, 0.75, 0.85]; // nhóm độ mạnh cho bảng prob của cửa sổ (≥ minStrength mới có cửa sổ)

export interface CollectOpts {
  range: { from: string; to: string | null };
  regime?: Map<string, RegimeLabel> | null;
  draws?: number; seed?: number;
  ent?: { L: number; W: number; b: number; w2: number } | null; // chỉ một bộ (lock); bỏ trống = cả lưới (dev)
}

const isUpA = (r: ConsRow | null) => !!r && r.e.label.startsWith("DONG_THUAN") && r.e.majority === "TANG";

export function collectSymbol(ma: string, daily: Cong0Bar[], c0: Cong0Analysis, rows: ConsRow[], idx: Map<string, Cong0Bar>, o: CollectOpts): SymbolCollect {
  const ctx = symbolCtx(ma, c0, idx, { draws: o.draws, seed: o.seed });
  const score = (ri: number, kind: string) => scoreAt(ctx, rows[ri].t, kind, rows[ri].wi);
  const keep = <T,>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null && Number.isFinite((x as unknown as EvObs).value));
  const ens1 = { a: keep(firstConsensus(rows, "TANG", "a", o.range).map((i) => score(i, "ENS1a"))), b: keep(firstConsensus(rows, "TANG", "b", o.range).map((i) => score(i, "ENS1b"))) };
  const ens4 = { a: keep(firstConsensus(rows, "GIAM", "a", o.range).map((i) => score(i, "ENS4a"))), b: keep(firstConsensus(rows, "GIAM", "b", o.range).map((i) => score(i, "ENS4b"))) };

  // H-ENS-2: sự kiện mua Cổng 0, chia theo cờ LECH_NGUOC của tuần đã đóng gần nhất. Không có hàng tuần (chưa đủ dữ liệu) thì bỏ.
  const ens2: Ens2Obs[] = [];
  for (const t of cong0BuyEvents(c0, o.range)) {
    const r = rowAt(rows, t);
    if (!r) continue;
    const s = scoreAt(ctx, t, "ENS2", r.wi);
    if (s && Number.isFinite(s.value)) ens2.push({ ...s, lech: r.e.flags.includes("LECH_NGUOC") });
  }

  // H-ENS-3: cửa sổ đáy của chu kỳ W (độ mạnh đạt, không cờ CK_LECH_XU_HUONG) so với placebo thời gian cùng độ dài, bắt đầu đều trong [i + 1, i + P].
  const { weeks, lows } = majorWeeklyLows(daily);
  const lowSet = new Uint8Array(weeks + 1);
  for (const j of lows) lowSet[j] = 1;
  const pre = new Int32Array(weeks + 2);
  for (let j = 0; j <= weeks; j++) pre[j + 1] = pre[j] + lowSet[j];
  const anyLow = (a: number, b: number) => pre[b + 1] - pre[a] > 0;
  const ens3: Ens3Sym = { ma, n: 0, hits: 0, pl: 0, byStrength: STRENGTH_BINS.map((lo) => ({ lo, n: 0, hits: 0, pl: 0 })) };
  for (const r of rows) {
    if (r.date < o.range.from || (o.range.to && r.date > o.range.to)) continue;
    const tc = r.tc;
    if (!tc || tc.st === "KHONG_RO" || tc.from == null || tc.to == null || tc.p == null || r.e.flags.includes("CK_LECH_XU_HUONG")) continue;
    // Đáy swing gần cuối chuỗi chưa kịp xác nhận: chỉ chấm cửa sổ (thật và giả dược) kết thúc trước CONFIRM_W tuần cuối, để hai bên cùng điều kiện.
    const lastOk = weeks - 1 - CONFIRM_W;
    if (tc.to > lastOk) continue;
    const len = tc.to - tc.from, i = r.wi;
    let ok = 0, hit = 0;
    for (let s = i + 1; s <= i + tc.p; s++) { if (s + len > lastOk) break; ok++; if (anyLow(s, s + len)) hit++; }
    if (!ok) continue;
    const h = anyLow(tc.from, tc.to) ? 1 : 0, pl = hit / ok;
    ens3.n++; ens3.hits += h; ens3.pl += pl;
    const bin = [...ens3.byStrength].reverse().find((b) => tc.str >= b.lo)!;
    bin.n++; bin.hits += h; bin.pl += pl;
  }

  // H-ENT-1 / H-ENT-2: so cặp theo ý định giao dịch với chính sự kiện H-ENS-1 (biến thể a).
  const ent1: Record<string, PairedObs[]> = {}, ent2: Record<string, PairedObs[]> = {};
  const wk = aggregate(daily, "W");
  const Ls = o.ent ? [o.ent.L] : ENT_GRID.L, Ws = o.ent ? [o.ent.W] : ENT_GRID.W, bs = o.ent ? [o.ent.b] : ENT_GRID.b, W2 = o.ent ? [o.ent.w2] : ENT_GRID.W;
  for (const ri of firstConsensus(rows, "TANG", "a", o.range)) {
    const r = rows[ri], t = r.t, base = ctx.trade(t);
    if (!base) continue;
    const exBase = base.net - base.ir;
    const cash = -base.ir; // không khớp: giữ tiền mặt cùng 20 phiên của lệnh gốc
    const paired = (d: number | null): PairedObs => {
      const v = d === null ? null : ctx.trade(d);
      return { date: ctx.dates[t], d: (v ? v.net - v.ir : cash) - exBase, filled: !!v };
    };
    for (const L of Ls) {
      if (r.wi - L < 0) continue;
      let pivot = -Infinity;
      for (let j = r.wi - L; j < r.wi; j++) pivot = Math.max(pivot, wk[j].high);
      for (const W of Ws) for (const b of bs) {
        let hitD: number | null = null;
        for (let d = t; d < Math.min(daily.length, t + W); d++) if (daily[d].low <= pivot * (1 + b) && daily[d].close >= pivot * (1 - b)) { hitD = d; break; }
        (ent1[`${L}|${W}|${b}`] ??= []).push(paired(hitD));
      }
    }
    for (const W of W2) {
      let hitD: number | null = null;
      for (let d = t; d < Math.min(daily.length, t + W); d++) {
        const lab = c0.granville.label[d];
        if (lab && lab[0] === "M" && isUpA(rowAt(rows, d))) { hitD = d; break; }
      }
      (ent2[`${W}`] ??= []).push(paired(hitD));
    }
  }

  // H-REG-1: nhóm giữ / bỏ theo nhãn bộ lọc HMM của phiên sự kiện (biết sau phiên đóng cửa t; lệnh vào t + 1).
  const reg1: SymbolCollect["reg1"] = [];
  let regMissing = 0;
  if (o.regime) for (const ev of ens1.a) { const g = o.regime.get(ev.date); if (g) reg1.push({ ...ev, regime: g }); else regMissing++; }

  // Độ phủ, chuỗi trạng thái cho kappa, độ đổi nhãn (TC-2 mô tả).
  const inRange = rows.filter((r) => r.date >= o.range.from && (!o.range.to || r.date <= o.range.to));
  const coverage: SymbolCollect["coverage"] = { weeks: inRange.length, labels: {}, huong: {}, valid: {} };
  const states: SymbolCollect["states"] = Object.fromEntries(VOTERS.map((s) => [s, [] as CanonicalState[]]));
  for (const r of inRange) {
    coverage.labels[r.e.label] = (coverage.labels[r.e.label] ?? 0) + 1;
    const h = r.e.huong ?? "—"; coverage.huong[h] = (coverage.huong[h] ?? 0) + 1;
    for (const s of VOTERS) {
      const v = r.votes.find((x) => x.s === s);
      const st: CanonicalState = v && !v.tam ? v.st : "KHONG_RO";
      states[s]!.push(st);
      if (st !== "KHONG_RO") coverage.valid[s] = (coverage.valid[s] ?? 0) + 1;
    }
  }
  const dirOf = (r: ConsRow) => (r.e.label.startsWith("DONG_THUAN") ? r.e.majority ?? "—" : "—");
  let changes = 0, cancelled = 0;
  for (let i = 1; i < inRange.length; i++) {
    if (dirOf(inRange[i]) === dirOf(inRange[i - 1])) continue;
    changes++;
    for (let k = i + 1; k < Math.min(inRange.length, i + 4); k++) if (dirOf(inRange[k]) === dirOf(inRange[i - 1])) { cancelled++; break; }
  }
  const years = inRange.length ? Math.max(1 / 52, (Date.parse(inRange[inRange.length - 1].date) - Date.parse(inRange[0].date)) / (365.25 * 864e5)) : 0;
  return { ma, ens1, ens4, ens2, ens3, ent1, ent2, reg1, regMissing, coverage, states, churn: { years, changes, cancelled } };
}
