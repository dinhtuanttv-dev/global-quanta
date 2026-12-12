// @gq/quant-core · cycle3d v1.3 · kiểm định — bảng tuần của một mã (đặc tả mục 7.3).
// Điểm đánh giá: phiên D1 ĐẦU TIÊN của mỗi tuần mới, tức phiên đầu tiên mà closedIndex coi tuần trước là đã đóng. Hệ đang chạy (job 15:50) cũng
// chỉ thấy tuần đóng ở phiên đó, nên dùng phiên này là đúng thời điểm thông tin có thật. Lệnh vào giá mở cửa phiên kế (simulateTrade t + 1).
// Độ lệch so với đặc tả 7.3 ("mở cửa phiên đầu tiên sau khi nến tuần đóng"): trễ một phiên, ghi rõ trong tệp đăng ký trước.
// Mỗi tuần chạy lại analyzeCycle3d trên tiền tố (Wyckoff không nhân quả trên chuỗi đầy đủ), dùng chung một bản Cổng 0 đầy đủ (nhân quả).
import type { Cong0Analysis } from "../../cong0/analyze";
import type { Cong0Bar } from "../../cong0/types";
import { aggregate, closedIndex } from "../../mtf3/series";
import type { CanonicalState } from "../../phaseCore/canonical";
import { analyzeCycle3d } from "../analyze";
import type { Cycle3DConfig } from "../core/config";
import { cycle3dConfigHash, CYCLE3D_RULE_VERSION } from "../core/config";
import { VOTERS, type Cycle3DView, type EnsembleRow, type School } from "../core/contract";
import { consensus, maLechNhieu } from "../ensemble/consensus";

/** Phiếu khung W thô (trước gộp nhóm), đủ để tính lại đồng thuận với bất kỳ groups nào. */
export interface RawVote { s: School; st: CanonicalState; tam: boolean; lab: string }
export interface PanelRow {
  t: number;                 // chỉ số phiên D1 đánh giá
  date: string;              // ngày của phiên đó
  wi: number;                // chỉ số tuần đã đóng (chuỗi tuần của mã)
  wDate: string;             // ngày nến tuần đó
  votes: RawVote[];
  s4: boolean;               // PHA_LECH_S4 của Cổng 0 tại t
  tc: { p: number | null; str: number; ph: number | null; st: CanonicalState; from: number | null; to: number | null } | null;
}
export interface SymbolPanel { ma: string; ruleVersion: string; cfgHash: string; cutoff: string | null; n: number; rows: PanelRow[] }

/** Chỉ số các phiên D1 bắt đầu tuần mới (tuần trước vừa đóng), từ ngày `from`. */
export function evalPoints(daily: readonly Cong0Bar[], from = "0000-00-00"): number[] {
  const wk = aggregate(daily as Cong0Bar[], "W"), wIdx = closedIndex(daily as Cong0Bar[], wk, "W");
  const out: number[] = [];
  for (let t = 1; t < daily.length; t++) if (wIdx[t] >= 0 && wIdx[t] !== wIdx[t - 1] && daily[t].date.slice(0, 10) >= from) out.push(t);
  return out;
}

export interface PanelOpts { from?: string; cutoff?: string | null; onRow?: (i: number, n: number) => void }

export function buildPanel(ma: string, daily: Cong0Bar[], cong0: Cong0Analysis, cfg: Cycle3DConfig, o: PanelOpts = {}): SymbolPanel {
  const rows: PanelRow[] = [];
  const pts = evalPoints(daily, o.from);
  pts.forEach((t, i) => {
    const asOf = daily[t].date.slice(0, 10);
    const rec = analyzeCycle3d({ symbol: ma, daily, asOf, cong0, cfg, runs: [], schools: VOTERS, evaluation: { skipHash: true, wOnly: true, trace: true } });
    const W = rec.views.W;
    const tc = rec.trace?.tcW ?? null;
    rows.push({
      t, date: asOf, wi: rec.trace!.wClosed, wDate: (W.find((v) => v.barDate)?.barDate ?? "").slice(0, 10),
      votes: W.filter((v) => v.votes).map((v) => ({ s: v.school, st: v.state, tam: v.warnings.some((w) => w.startsWith("PHA_TAM")), lab: v.nativeLabel })),
      s4: !!rec.trace?.phaLechS4,
      tc: tc ? { p: tc.period, str: Math.round(tc.strength * 1e6) / 1e6, ph: tc.phaseDeg == null ? null : Math.round(tc.phaseDeg * 100) / 100, st: tc.state,
        from: tc.nextTrough?.fromIndex ?? null, to: tc.nextTrough?.toIndex ?? null } : null,
    });
    o.onRow?.(i + 1, pts.length);
  });
  return { ma, ruleVersion: CYCLE3D_RULE_VERSION, cfgHash: cycle3dConfigHash(cfg), cutoff: o.cutoff ?? null, n: daily.length, rows };
}

/** Phiếu thô -> view tối thiểu mà consensus đọc (school, frame, votes, state, warnings). */
function asViews(r: PanelRow): Cycle3DView[] {
  return r.votes.map((v) => ({ school: v.s, ruleVersion: "", frame: "W", barIndex: r.wi, barDate: r.wDate, x: null, y: null, z: null, state: v.st,
    nativeLabel: v.lab, window: null, invalidation: null, confidence: 0, status: "MO_TA", votes: true, warnings: v.tam ? ["PHA_TAM"] : [] }));
}

export interface ConsRow extends PanelRow { e: EnsembleRow }

/** Đồng thuận từng tuần với groups cho trước (groups chọn trên dev bằng kappa). MA_LECH_NHIEU tính từ chính lịch sử của bảng. */
export function consensusRows(p: SymbolPanel, groups: readonly (readonly string[])[], cfg: Cycle3DConfig): ConsRow[] {
  const hist: boolean[] = [];
  return p.rows.map((r) => {
    const e = consensus(asViews(r), groups, { phaLechS4: r.s4, ens2Status: "MO_TA" });
    const lech = e.flags.includes("LECH_NGUOC");
    if (maLechNhieu([...hist, lech], cfg.maLechNhieu.lookbackW, cfg.maLechNhieu.share)) e.flags.push("MA_LECH_NHIEU");
    hist.push(lech);
    return { ...r, e };
  });
}
