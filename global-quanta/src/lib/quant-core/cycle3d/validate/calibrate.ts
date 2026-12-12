// @gq/quant-core · cycle3d v1.3 · kiểm định — chọn các khóa TẠM trên dev (đặc tả mục 5). Chỉ dùng ĐỘ PHỦ và ĐỘ DÀI, không dùng lợi suất.
//   minStrength: giá trị nhỏ nhất của lưới sao cho trên chuỗi XÁO TRỘN lợi suất của chính từng mã (giữ biến động, phá chu kỳ),
//                tỷ lệ nến có trạng thái chu kỳ rõ ≤ 20%.
//   Trung vị tuổi giai đoạn Weinstein (M, W, D) và số tuần mỗi pha Cổng 0: trung vị độ dài các đoạn ĐÃ KẾT THÚC (bỏ đoạn đầu và cuối bị cắt).
import { mulberry32 } from "../../cong0/synthetic";
import type { Bar } from "../../math";
import { ribbon3 } from "../../mtf3/ribbon";
import { stagesOnDaily } from "../../phaseCore/weinstein";
import { timeCycleSeries, type TimeCycleParams } from "../schools/timeCycleCore";
import type { SymbolPanel } from "./panel";

export const STRENGTH_GRID: readonly number[] = Array.from({ length: 14 }, (_, i) => Math.round((0.3 + 0.05 * i) * 100) / 100); // 0,30 … 0,95
export const CLEAR_MAX = 0.2;

/** Biểu đồ tần suất độ mạnh (100 ô 0,01) trên chuỗi xáo trộn. `total` = số nến đã có chu kỳ (sau khởi động). */
export interface StrengthHist { bins: number[]; total: number }
export const emptyHist = (): StrengthHist => ({ bins: new Array(101).fill(0), total: 0 });
export function mergeHist(a: StrengthHist, b: StrengthHist): StrengthHist { return { bins: a.bins.map((x, i) => x + b.bins[i]), total: a.total + b.total }; }

/** Xáo trộn lợi suất log của chuỗi đóng cửa (Fisher–Yates, hạt giống cố định), dựng lại giá từ giá đầu. */
export function shuffledCloses(close: readonly number[], seed: number): number[] {
  if (close.length < 3) return close.slice();
  const r = close.slice(1).map((c, i) => Math.log(c / close[i]));
  const rnd = mulberry32(seed);
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = r[i]; r[i] = r[j]; r[j] = t; }
  const out = [close[0]];
  for (const x of r) out.push(out[out.length - 1] * Math.exp(x));
  return out;
}

export function strengthHist(close: readonly number[], p: TimeCycleParams, seed: number): StrengthHist {
  const h = emptyHist();
  for (const b of timeCycleSeries(shuffledCloses(close, seed), p)) {
    if (b.period == null || b.phaseDeg == null) continue;
    h.total++; h.bins[Math.max(0, Math.min(100, Math.floor(b.strength * 100 + 1e-9)))]++;
  }
  return h;
}

/** Tỷ lệ nến rõ (strength ≥ ms) theo biểu đồ gộp. */
export const clearShare = (h: StrengthHist, ms: number) => (h.total ? h.bins.slice(Math.round(ms * 100)).reduce((s, x) => s + x, 0) / h.total : 0);

/** Giá trị nhỏ nhất của lưới có tỷ lệ rõ ≤ CLEAR_MAX. null nếu không có (khi đó giữ TAM và ghi lý do). */
export function pickMinStrength(h: StrengthHist, grid = STRENGTH_GRID, maxShare = CLEAR_MAX): { value: number | null; table: { ms: number; share: number }[] } {
  const table = grid.map((ms) => ({ ms, share: Math.round(clearShare(h, ms) * 1e4) / 1e4 }));
  return { value: table.find((r) => r.share <= maxShare)?.ms ?? null, table };
}

/** Độ dài các đoạn đã kết thúc của một chuỗi nhãn (bỏ đoạn đầu, đoạn cuối và nhãn trong `skip`). `ages` (nếu có) = tuổi tại nến cuối đoạn. */
export function completedRuns(labels: readonly string[], skip: readonly string[] = ["NA"], ages?: readonly number[]): number[] {
  const out: number[] = [];
  let start = 0;
  for (let i = 1; i <= labels.length; i++) {
    if (i < labels.length && labels[i] === labels[i - 1]) continue;
    const lab = labels[i - 1], first = start === 0, lastRun = i === labels.length;
    if (!first && !lastRun && !skip.includes(lab)) out.push(ages ? ages[i - 1] : i - start);
    start = i;
  }
  return out;
}

export const medianOf = (xs: readonly number[]): number | null => {
  const s = xs.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Đoạn giai đoạn của một mã: Weinstein M và D (mtf3, tuổi theo nến của khung) trên chuỗi ngày đã cắt; W và Cổng 0 từ bảng tuần. */
export function stageRuns(daily: Bar[], panel: SymbolPanel): { M: number[]; W: number[]; D: number[]; cong0: number[] } {
  const r = ribbon3(daily);
  // Nhãn chiếu về từng phiên ngày, nên độ dài đoạn lấy theo tuổi tại phiên cuối đoạn (đơn vị: nến của khung — tháng với M, phiên với D).
  const runsFrame = (f: "M" | "D") => { const s = stagesOnDaily(daily, f, r); return completedRuns(s.stage, ["NA"], s.age); };
  // W và Cổng 0: chỉ các hàng tuần liền nhau (wi tăng 1) mới nối thành một đoạn.
  const seq = (sc: string) => { const out: string[] = []; let prev = -2; for (const row of panel.rows) { if (row.wi !== prev + 1 && out.length) out.push("__GAP__"); out.push(row.votes.find((v) => v.s === sc)?.lab ?? "NA"); prev = row.wi; } return out; };
  return { M: runsFrame("M"), W: completedRuns(seq("weinstein"), ["NA", "__GAP__"]), D: runsFrame("D"), cong0: completedRuns(seq("cong0"), ["P0", "—", "__GAP__"]) };
}
