// @gq/quant-core · cycle3d v1.3 — điểm vào: một mã, một phiên asOf -> năm trường phái × ba khung + nhãn đồng thuận khung W.
// Nhân quả: cắt chuỗi ngày ở asOf trước mọi tính toán; khung W/M chỉ dùng nến đã đóng (closedIndex của mtf3).
// Không tính lại Cổng 0 nếu job quét đã có sẵn (truyền vào `cong0`), để mỗi mã chỉ chạy Cổng 0 một lần.
import type { Bar } from "../math";
import { aggregate, closedIndex } from "../mtf3/series";
import { analyzeCong0, type Cong0Analysis } from "../cong0/analyze";
import { sha256Hex, stableStringify } from "../cong0/hash";
import { statusOf, RUNS, type RunRecord } from "../validation/registry";
import type { EvidenceLevel } from "../phaseCore/evidence";
import type { Cycle3DView, EnsembleRow, Frame, School, SchoolInput } from "./core/contract";
import { CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION, cycle3dConfigHash, type Cycle3DConfig } from "./core/config";
import { weinsteinViews } from "./schools/weinstein";
import { cong0Views } from "./schools/cong0";
import { wyckoffViews } from "./schools/wyckoff";
import { timeCycleViews } from "./schools/timeCycle";
import { elliottViews } from "./schools/elliott";
import { consensus, maLechNhieu } from "./ensemble/consensus";

export interface AnalyzeCycle3DInput {
  symbol: string;
  daily: Bar[];
  asOf?: string;                  // YYYY-MM-DD; bỏ trống = phiên cuối
  cong0?: Cong0Analysis | null;   // bản đã tính của job quét (cùng chuỗi, cùng asOf)
  lechHistory?: readonly boolean[]; // LECH_NGUOC của các tuần trước (job quét giữ)
  cfg?: Cycle3DConfig;
  runs?: readonly RunRecord[];
  schools?: readonly School[];    // tắt bớt trường phái (công tắc vận hành); mặc định đủ năm
}

export interface Cycle3DRecord {
  symbol: string; asOf: string | null; ruleVersion: string; cfgHash: string; inputHash: string;
  views: Record<Frame, Cycle3DView[]>;
  ensemble: EnsembleRow;
  statuses: Record<string, EvidenceLevel>;
  timingsMs?: Partial<Record<School, number>>;
}

export const ENSEMBLE_HYPS = ["C3D/H-ENS-1", "C3D/H-ENS-2", "C3D/H-ENS-3", "C3D/H-ENS-4"] as const;

export function analyzeCycle3d(input: AnalyzeCycle3DInput): Cycle3DRecord {
  const cfg = input.cfg ?? CYCLE3D_CONFIG, runs = input.runs ?? RUNS;
  const on = new Set<School>(input.schools ?? ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);
  const daily = input.asOf ? input.daily.filter((b) => b.date.slice(0, 10) <= input.asOf!) : input.daily.slice();
  const statuses = Object.fromEntries(ENSEMBLE_HYPS.map((h) => [h, statusOf(h, runs)])) as Record<string, EvidenceLevel>;
  const cfgHash = cycle3dConfigHash(cfg);
  const inputHash = `sha256:${sha256Hex(stableStringify({ d: daily.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]), cfgHash, v: CYCLE3D_RULE_VERSION }))}`;
  const empty: Record<Frame, Cycle3DView[]> = { M: [], W: [], D: [] };
  if (!daily.length) return { symbol: input.symbol, asOf: null, ruleVersion: CYCLE3D_RULE_VERSION, cfgHash, inputHash, views: empty, statuses,
    ensemble: { frame: "W", majority: null, k: 0, n: 0, label: "THIEU_TIN_HIEU", flags: [], buyCap: "KHONG_DOI" } };

  const weekly = aggregate(daily, "W"), monthly = aggregate(daily, "M");
  const wIdx = closedIndex(daily, weekly, "W"), mIdx = closedIndex(daily, monthly, "M");
  const si: SchoolInput = { symbol: input.symbol, daily, weekly, monthly, wClosed: wIdx[daily.length - 1], mClosed: mIdx[daily.length - 1] };

  const timings: Partial<Record<School, number>> = {};
  const timed = (s: School, f: () => Cycle3DView[]) => { if (!on.has(s)) return []; const t0 = performance.now(); const r = f(); timings[s] = Math.round(performance.now() - t0); return r; };

  let c0: Cong0Analysis | null = input.cong0 ?? null;
  const all: Cycle3DView[] = [
    ...timed("weinstein", () => weinsteinViews(si, cfg)),
    ...timed("cong0", () => { if (!c0) { try { c0 = analyzeCong0(daily, { ma: input.symbol }); } catch { c0 = null; } } return cong0Views(c0, cfg); }),
    ...timed("wyckoff", () => wyckoffViews(si, cfg)),
    ...timed("timeCycle", () => timeCycleViews(si, cfg, statuses["C3D/H-ENS-3"])),
    ...timed("elliott", () => elliottViews(input.symbol, daily)),
  ];
  const phaLechS4 = !!(c0 && (c0 as Cong0Analysis).latest()?.co.pha_lech_s4);
  const ens = consensus(all, cfg.groups, { phaLechS4, ens2Status: statuses["C3D/H-ENS-2"] });
  if (input.lechHistory && maLechNhieu([...input.lechHistory, ens.flags.includes("LECH_NGUOC")], cfg.maLechNhieu.lookbackW, cfg.maLechNhieu.share)) ens.flags.push("MA_LECH_NHIEU");
  if (ens.flags.includes("CK_LECH_XU_HUONG")) for (const v of all) if (v.school === "timeCycle") v.window = null; // quy tắc 5
  // Mức bằng chứng: chỉ sổ giả thuyết gán. Nhãn đồng thuận TANG / GIAM có giả thuyết riêng; mọi view khác MO_TA tới khi có kiểm định.
  const views: Record<Frame, Cycle3DView[]> = { M: all.filter((v) => v.frame === "M"), W: all.filter((v) => v.frame === "W"), D: all.filter((v) => v.frame === "D") };
  return { symbol: input.symbol, asOf: daily[daily.length - 1].date.slice(0, 10), ruleVersion: CYCLE3D_RULE_VERSION, cfgHash, inputHash, views, ensemble: ens, statuses, timingsMs: timings };
}

export interface Cycle3DSummaryRow {
  ma: string; asOf: string | null; nhan: string; da_so: string | null; k: number; n: number; co: string[]; buyCap: string;
  w: Partial<Record<School, string>>; trang_thai_bang_chung: EvidenceLevel;
}

/** Một dòng gọn cho bảng quét (vài trăm byte / mã). trang_thai_bang_chung là của nhãn đồng thuận hiện tại. */
export function summaryRow(r: Cycle3DRecord): Cycle3DSummaryRow {
  const st = r.ensemble.majority === "TANG" ? r.statuses["C3D/H-ENS-1"] : r.ensemble.majority === "GIAM" ? r.statuses["C3D/H-ENS-4"] : "MO_TA";
  return { ma: r.symbol, asOf: r.asOf, nhan: r.ensemble.label, da_so: r.ensemble.majority, k: r.ensemble.k, n: r.ensemble.n, co: r.ensemble.flags,
    buyCap: r.ensemble.buyCap, w: Object.fromEntries(r.views.W.map((v) => [v.school, v.nativeLabel])), trang_thai_bang_chung: st ?? "MO_TA" };
}
