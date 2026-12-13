// @gq/quant-core · Chu kỳ 3D v1.2 — dựng tập dữ liệu nhiều mã cho backtest / huấn luyện: chế độ thị trường, sổ ghi tiến của mọi mã,
// lợi suất vượt trội 13 tuần so với trung bình tập đủ điều kiện cùng kỳ. Không gọi mạng; người gọi tự nạp dữ liệu.
import type { Bar } from "../../math";
import { analyzeStructure, type Cycle3dResult } from "./engine";
import type { Cycle3dParams } from "./params";
import { marketRegime, type RegimeRow } from "./regime";
import { isoWeekKey } from "./series";
import type { LedgerRow, StageRow } from "./types";

export interface UniverseMember { symbol: string; bars: Bar[]; delisted?: boolean }
export interface DatasetOptions {
  params?: Partial<Cycle3dParams>; asOf?: string;
  /** tập đủ điều kiện tại tuần t (thanh khoản, giá…); mặc định: mọi tuần có MA30w */
  eligible?: (symbol: string, r: Cycle3dResult, t: number) => boolean;
}
export interface Dataset { regime: RegimeRow[]; ledger: (LedgerRow & { fwdEx: number })[]; stages: Record<string, StageRow[]>; results: number }

/** GTGD trung bình 20 phiên tính tới phiên cuối tuần t (đơn vị: giá × KL theo đơn vị dữ liệu đầu vào). */
export function adv20(r: Cycle3dResult, t: number): number {
  const d = r.weeks[t].dayIndex;
  if (d < 19) return NaN;
  let s = 0;
  for (let j = d - 19; j <= d; j++) s += r.bars[j].close * r.bars[j].volume;
  return s / 20;
}

export function buildDataset(universe: UniverseMember[], index: Bar[], opt: DatasetOptions = {}): Dataset {
  const regime = marketRegime(index, universe.map((u) => u.bars));
  const rows: LedgerRow[] = [], stages: Record<string, StageRow[]> = {};
  // lợi suất 13 tuần của mọi mã đủ điều kiện theo tuần bắt đầu => trung bình tập để tính lợi suất vượt trội
  const univRet = new Map<string, { s: number; n: number }>();
  for (const u of universe) {
    const r = analyzeStructure({ symbol: u.symbol, bars: u.bars, index, regime, delisted: u.delisted, asOf: opt.asOf, params: opt.params });
    stages[u.symbol] = r.stages;
    const H = r.params.horizon, ok = (t: number) => (opt.eligible ? opt.eligible(u.symbol, r, t) : Number.isFinite(r.weeks[t].ma30w));
    for (let t = 0; t + H < r.weeks.length; t++) {
      if (!ok(t)) continue;
      const ret = r.weeks[t + H].close / r.weeks[t + 1].open - 1, k = isoWeekKey(r.weeks[t].date), a = univRet.get(k) ?? { s: 0, n: 0 };
      if (Number.isFinite(ret)) { a.s += ret; a.n++; univRet.set(k, a); }
    }
    for (const l of r.ledger) if (ok(l.t)) rows.push(l);
  }
  const ledger = rows.map((l) => {
    const a = univRet.get(isoWeekKey(l.date));
    return { ...l, fwdEx: a && a.n > 0 && Number.isFinite(l.fwdRet) ? l.fwdRet - a.s / a.n : NaN };
  });
  return { regime, ledger, stages, results: universe.length };
}
