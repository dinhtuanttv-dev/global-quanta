// @gq/quant-core · cycle3d v1.3 — điểm vào: một mã, một phiên asOf -> năm trường phái × ba khung + nhãn đồng thuận khung W.
// Nhân quả: cắt chuỗi ngày ở asOf trước mọi tính toán; khung W/M chỉ dùng nến đã đóng (closedIndex của mtf3).
// Không tính lại Cổng 0 nếu job quét đã có sẵn (truyền vào `cong0`), để mỗi mã chỉ chạy Cổng 0 một lần.
import type { Bar } from "../math";
import { aggregate, closedIndex } from "../mtf3/series";
import { analyzeCong0, type Cong0Analysis } from "../cong0/analyze";
import type { Exchange } from "../cong0/types";
import { sha256Hex, stableStringify } from "../cong0/hash";
import { statusOf, RUNS, type RunRecord } from "../validation/registry";
import type { EvidenceLevel } from "../phaseCore/evidence";
import type { Cycle3DView, EnsembleRow, Frame, School, SchoolInput } from "./core/contract";
import { CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION, cycle3dConfigHash, type Cycle3DConfig } from "./core/config";
import { weinsteinViews } from "./schools/weinstein";
import { cong0Views } from "./schools/cong0";
import { wyckoffViews } from "./schools/wyckoff";
import { timeCycleViews } from "./schools/timeCycle";
import type { TimeCycleBar } from "./schools/timeCycleCore";
import { elliottViews } from "./schools/elliott";
import { consensus, maLechNhieu } from "./ensemble/consensus";

export interface AnalyzeCycle3DInput {
  symbol: string;
  daily: Bar[];
  asOf?: string;                  // YYYY-MM-DD; bỏ trống = phiên cuối
  cong0?: Cong0Analysis | null;   // bản đã tính của job quét (cùng chuỗi, cùng asOf)
  exchange?: Exchange;            // sàn của mã: Cổng 0 dùng biên độ trần/sàn theo sàn khi phải tự tính
  lechHistory?: readonly boolean[]; // LECH_NGUOC của các tuần trước (job quét giữ)
  cfg?: Cycle3DConfig;
  runs?: readonly RunRecord[];
  schools?: readonly School[];    // tắt bớt trường phái (công tắc vận hành); mặc định đủ năm
  /** Tùy chọn cho vòng kiểm định (validate/): bỏ hash đầu vào, chỉ tính khung W của các trường phái tốn kém, trả vết chu kỳ W thô. */
  evaluation?: { skipHash?: boolean; wOnly?: boolean; trace?: boolean };
}

export interface Cycle3DTrace {
  wClosed: number;                // chỉ số tuần đã đóng gần nhất (trên chuỗi tuần của đầu vào)
  tcW: TimeCycleBar | null;       // thanh chu kỳ W thô, kể cả cửa sổ theo chỉ số tuần (không phụ thuộc H-ENS-3)
  phaLechS4: boolean;
}

export interface Cycle3DRecord {
  symbol: string; asOf: string | null; ruleVersion: string; cfgHash: string; inputHash: string;
  views: Record<Frame, Cycle3DView[]>;
  ensemble: EnsembleRow;
  statuses: Record<string, EvidenceLevel>;
  timingsMs?: Partial<Record<School, number>>;
  trace?: Cycle3DTrace;
}

export const ENSEMBLE_HYPS = ["C3D/H-ENS-1", "C3D/H-ENS-1B", "C3D/H-ENS-2", "C3D/H-ENS-3", "C3D/H-ENS-4"] as const;

/** Mức bằng chứng hiện hành của các giả thuyết đồng thuận (đọc sổ validation/registry). Giao diện dùng để quyết định hiện cửa sổ thời gian. */
export const cycle3dStatuses = (runs: readonly RunRecord[] = RUNS): Record<string, EvidenceLevel> =>
  Object.fromEntries(ENSEMBLE_HYPS.map((h) => [h, statusOf(h, runs)])) as Record<string, EvidenceLevel>;

export function analyzeCycle3d(input: AnalyzeCycle3DInput): Cycle3DRecord {
  const cfg = input.cfg ?? CYCLE3D_CONFIG, runs = input.runs ?? RUNS, ev = input.evaluation ?? {};
  const on = new Set<School>(input.schools ?? ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);
  const daily = input.asOf ? input.daily.filter((b) => b.date.slice(0, 10) <= input.asOf!) : input.daily.slice();
  const statuses = cycle3dStatuses(runs);
  const cfgHash = cycle3dConfigHash(cfg);
  const inputHash = ev.skipHash ? "sha256:bo-qua" : `sha256:${sha256Hex(stableStringify({ d: daily.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]), cfgHash, v: CYCLE3D_RULE_VERSION }))}`;
  const empty: Record<Frame, Cycle3DView[]> = { M: [], W: [], D: [] };
  if (!daily.length) return { symbol: input.symbol, asOf: null, ruleVersion: CYCLE3D_RULE_VERSION, cfgHash, inputHash, views: empty, statuses,
    ensemble: { frame: "W", majority: null, k: 0, n: 0, label: "THIEU_TIN_HIEU", flags: [], buyCap: "KHONG_DOI", huong: null } };

  const weekly = aggregate(daily, "W"), monthly = aggregate(daily, "M");
  const wIdx = closedIndex(daily, weekly, "W"), mIdx = closedIndex(daily, monthly, "M");
  const last = daily.length - 1;
  const si: SchoolInput = { symbol: input.symbol, daily, weekly, monthly, wClosed: wIdx[last], mClosed: mIdx[last] };

  const timings: Partial<Record<School, number>> = {};
  const timed = (s: School, f: () => Cycle3DView[]) => { if (!on.has(s)) return []; const t0 = performance.now(); const r = f(); timings[s] = Math.round(performance.now() - t0); return r; };

  // Cổng 0: bản job quét truyền vào có thể dài hơn chuỗi đã cắt ở asOf (kiểm định dev). Đọc đúng phiên `last` của nó, sau khi khớp ngày.
  let c0: Cong0Analysis | null = input.cong0 ?? null;
  let c0At = last;
  if (c0 && (c0.bars.length <= last || c0.bars[last].date.slice(0, 10) !== daily[last].date.slice(0, 10) || c0.bars[0].date.slice(0, 10) !== daily[0].date.slice(0, 10))) c0 = null; // không khớp chuỗi: tính lại
  const trace: { W?: TimeCycleBar | null } = {};
  const all: Cycle3DView[] = [
    ...timed("weinstein", () => weinsteinViews(si, cfg)),
    ...timed("cong0", () => { if (!c0) { try { c0 = analyzeCong0(daily, { ma: input.symbol, exchange: input.exchange }); c0At = last; } catch { c0 = null; } } return cong0Views(c0, cfg, c0 ? c0At : undefined); }),
    ...timed("wyckoff", () => wyckoffViews(si, cfg, { skipD: ev.wOnly })),
    ...timed("timeCycle", () => timeCycleViews(si, cfg, statuses["C3D/H-ENS-3"], { skipD: ev.wOnly, trace: ev.trace ? trace : undefined })),
    ...timed("elliott", () => elliottViews(input.symbol, daily)),
  ];
  // PHA_LECH_S4 đọc ĐÚNG phiên đang xét (không phải phiên cuối của bản Cổng 0 dài hơn).
  const c0a = c0 as Cong0Analysis | null;
  const phaLechS4 = !!(c0a && c0a.bars.length > c0At && c0a.record(c0At)?.co.pha_lech_s4);
  const ens = consensus(all, cfg.groups, { phaLechS4, ens2Status: statuses["C3D/H-ENS-2"] });
  if (input.lechHistory && maLechNhieu([...input.lechHistory, ens.flags.includes("LECH_NGUOC")], cfg.maLechNhieu.lookbackW, cfg.maLechNhieu.share)) ens.flags.push("MA_LECH_NHIEU");
  if (ens.flags.includes("CK_LECH_XU_HUONG")) for (const v of all) if (v.school === "timeCycle") v.window = null; // quy tắc 5
  // Mức bằng chứng: chỉ sổ giả thuyết gán. Nhãn đồng thuận TANG / GIAM có giả thuyết riêng; mọi view khác MO_TA tới khi có kiểm định.
  const views: Record<Frame, Cycle3DView[]> = { M: all.filter((v) => v.frame === "M"), W: all.filter((v) => v.frame === "W"), D: all.filter((v) => v.frame === "D") };
  return { symbol: input.symbol, asOf: daily[last].date.slice(0, 10), ruleVersion: CYCLE3D_RULE_VERSION, cfgHash, inputHash, views, ensemble: ens, statuses, timingsMs: timings,
    ...(ev.trace ? { trace: { wClosed: si.wClosed, tcW: trace.W ?? null, phaLechS4 } } : {}) };
}

export interface Cycle3DSummaryRow {
  ma: string; asOf: string | null; nhan: string; da_so: string | null; k: number; n: number; co: string[]; buyCap: string;
  w: Partial<Record<School, string>>; trang_thai_bang_chung: EvidenceLevel;
  /** Biến thể chỉ theo hướng (H-ENS-1B) và mức bằng chứng của nó. */
  huong: "TANG" | "GIAM" | null; trang_thai_huong: EvidenceLevel;
  /** Trường phái bỏ phiếu nhưng khung W KHÔNG RÕ, kèm mã lý do đầu tiên — để giao diện giải thích "Thiếu tín hiệu" / "Chưa rõ". Chỉ mô tả. */
  khong_ro?: { s: School; ly_do: string | null }[];
}

/**
 * Mức bằng chứng của nhãn đồng thuận hiện tại. Chỉ nhãn DONG_THUAN_* có giả thuyết riêng (H-ENS-1 cho TANG, H-ENS-4 cho GIAM).
 * LECH_NGUOC, CHUA_RO, THIEU_TIN_HIEU hay đa số TICH_LUY / PHAN_PHOI luôn MO_TA, dù đa số là TANG hay GIAM.
 */
export function labelEvidence(e: EnsembleRow, statuses: Record<string, EvidenceLevel>): EvidenceLevel {
  if (!e.label.startsWith("DONG_THUAN")) return "MO_TA";
  if (e.majority === "TANG") return statuses["C3D/H-ENS-1"] ?? "MO_TA";
  if (e.majority === "GIAM") return statuses["C3D/H-ENS-4"] ?? "MO_TA";
  return "MO_TA";
}

/** Mã lý do "không rõ" có nhãn tiếng Việt (phần trước dấu ":"). Cảnh báo khác (ví dụ CHUA_CO_BANG_KM) không phải lý do. */
export const C3D_UNCLEAR_CODES: ReadonlySet<string> = new Set(["KHONG_CO_CAU_TRUC", "CHUA_PHAN_LOAI", "CHU_KY_YEU", "CHUA_DU_DU_LIEU", "KHUNG_KHONG_HO_TRO", "TUAN_DANG_CHAY", "CHUYEN_PHA_BAT_THUONG"]);
export const unclearReason = (warnings: readonly string[] | undefined): string | null =>
  warnings?.find((w) => C3D_UNCLEAR_CODES.has(w.split(":")[0])) ?? null;

/** Một dòng gọn cho bảng quét (vài trăm byte / mã). trang_thai_bang_chung là của nhãn đồng thuận hiện tại. */
export function summaryRow(r: Cycle3DRecord): Cycle3DSummaryRow {
  const huong = r.ensemble.huong ?? null;
  return { ma: r.symbol, asOf: r.asOf, nhan: r.ensemble.label, da_so: r.ensemble.majority, k: r.ensemble.k, n: r.ensemble.n, co: r.ensemble.flags,
    buyCap: r.ensemble.buyCap, w: Object.fromEntries(r.views.W.map((v) => [v.school, v.nativeLabel])), trang_thai_bang_chung: labelEvidence(r.ensemble, r.statuses),
    huong, trang_thai_huong: huong ? (r.statuses["C3D/H-ENS-1B"] ?? "MO_TA") : "MO_TA",
    khong_ro: r.views.W.filter((v) => v.votes && v.state === "KHONG_RO").map((v) => ({ s: v.school, ly_do: unclearReason(v.warnings) })) };
}
