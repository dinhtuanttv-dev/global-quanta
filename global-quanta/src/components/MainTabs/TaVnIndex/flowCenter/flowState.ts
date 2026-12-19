// T-058 FS-v1 — trạng thái dòng tiền theo LUẬT CÔNG KHAI (docs/dong-tien/03_DAC_TA_V2.md §1). Mô tả, chưa kiểm định.
// Ngưỡng cố định trước khi xem dữ liệu (|z| ≥ 1 "đáng kể", KL cạn = KL/TB20 ≤ 0,7) — không chỉnh bằng dữ liệu 2025+.
// Đầu vào là z trượt theo lịch sử CHÍNH mã đó (backend/src/market/research/features.js):
//   E = zEffort (delta chủ động / KL TB20), R = zResult (lợi suất phiên), L = zLarge (delta lệnh lớn / KL TB20), V = logRvol = ln(KL / TB20).
import type { FlowSeriesDay } from "../../../../hooks/useResearch";

export type FlowStateId = "KEO" | "DE" | "HAP_THU_BAN" | "CHAN_MUA" | "GOM" | "XA" | "CAN_KL" | "LAN_LON";
export type Bias = 1 | -1 | 0;
export interface FlowStateDef { id: FlowStateId; label: string; bias: Bias; reading: string }

export const FLOW_STATES: Record<FlowStateId, FlowStateDef> = {
  KEO: { id: "KEO", label: "Kéo", bias: 1, reading: "giá tăng mạnh nhờ mua chủ động / lệnh lớn mua" },
  DE: { id: "DE", label: "Đè", bias: -1, reading: "giá giảm mạnh do bán chủ động / lệnh lớn bán" },
  HAP_THU_BAN: { id: "HAP_THU_BAN", label: "Hấp thụ bán", bias: 1, reading: "bán chủ động mạnh nhưng giá không giảm tương xứng, hoặc lệnh lớn đỡ khi giá giảm" },
  CHAN_MUA: { id: "CHAN_MUA", label: "Chặn mua", bias: -1, reading: "mua chủ động mạnh nhưng giá không tăng, hoặc lệnh lớn bán vào nhịp tăng" },
  GOM: { id: "GOM", label: "Gom âm thầm", bias: 1, reading: "lệnh lớn mua ròng, giá chưa chạy" },
  XA: { id: "XA", label: "Xả âm thầm", bias: -1, reading: "lệnh lớn bán ròng, giá chưa rơi" },
  CAN_KL: { id: "CAN_KL", label: "Cạn KL", bias: 0, reading: "KL thấp, không bên nào chủ động" },
  LAN_LON: { id: "LAN_LON", label: "Lẫn lộn", bias: 0, reading: "không có hành vi nổi trội" },
};
export const Z_SIG = 1;
export const LOW_RVOL_LOG = Math.log(0.7);

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
export interface FlowInputs { zEffort: number | null; zResult: number | null; zLarge: number | null; logRvol: number | null }

/** Trạng thái một phiên. null khi thiếu R hoặc thiếu cả E lẫn L (không đủ để nói gì). Luật đầu tiên khớp thắng. */
export function classifyFlowDay(d: FlowInputs): FlowStateDef | null {
  const R = d.zResult, E = fin(d.zEffort) ? d.zEffort : null, L = fin(d.zLarge) ? d.zLarge : null, V = fin(d.logRvol) ? d.logRvol : null;
  if (!fin(R) || (E === null && L === null)) return null;
  const e = E ?? 0, l = L ?? 0;
  if (R >= Z_SIG && (e >= Z_SIG || l >= Z_SIG)) return FLOW_STATES.KEO;
  if (R <= -Z_SIG && (e <= -Z_SIG || l <= -Z_SIG)) return FLOW_STATES.DE;
  if ((E !== null && e <= -Z_SIG && R >= -0.25) || (L !== null && l >= Z_SIG && R <= -0.5)) return FLOW_STATES.HAP_THU_BAN;
  if ((E !== null && e >= Z_SIG && R <= 0.25) || (L !== null && l <= -Z_SIG && R >= 0.5)) return FLOW_STATES.CHAN_MUA;
  if (L !== null && l >= Z_SIG && Math.abs(R) < Z_SIG) return FLOW_STATES.GOM;
  if (L !== null && l <= -Z_SIG && Math.abs(R) < Z_SIG) return FLOW_STATES.XA;
  if (V !== null && V <= LOW_RVOL_LOG && Math.abs(e) < Z_SIG && Math.abs(l) < Z_SIG) return FLOW_STATES.CAN_KL;
  return FLOW_STATES.LAN_LON;
}

const f2 = (x: number | null) => (fin(x) ? x.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : "—");
/** Lý do bằng số cho trạng thái (để người dùng tự kiểm luật). */
export function flowReasons(d: FlowInputs): string[] {
  const out: string[] = [];
  if (fin(d.zResult)) out.push(`giá ${d.zResult >= 0 ? "tăng" : "giảm"} (z lợi suất ${f2(d.zResult)})`);
  if (fin(d.zEffort)) out.push(`${d.zEffort >= 0 ? "mua" : "bán"} chủ động ròng z ${f2(d.zEffort)}`);
  if (fin(d.zLarge)) out.push(`lệnh lớn ${d.zLarge >= 0 ? "mua" : "bán"} ròng z ${f2(d.zLarge)}${Math.abs(d.zLarge) >= 3.99 ? " (mức cực đoan)" : ""}`);
  if (fin(d.logRvol)) out.push(`KL ${f2(Math.exp(d.logRvol))}× TB20`);
  return out;
}

export interface DayState { date: string; state: FlowStateDef | null }
export interface FlowStateView {
  latest: DayState | null;
  /** Đầu vào của phiên mới nhất (để hiện lý do bằng số). */
  latestInputs: FlowSeriesDay;
  days: DayState[];
  /** Số phiên liên tiếp (tính tới phiên mới nhất) có cùng nghiêng ≠ 0 với phiên mới nhất; 0 khi phiên mới nhất nghiêng 0 / thiếu. */
  streak: number;
  /** Ngày phiên gần nhất có nghiêng NGƯỢC dấu với phiên mới nhất (đổi chiều), null nếu không có trong chuỗi. */
  lastFlipDate: string | null;
  /** Lũy kế 20 phiên: delta lệnh lớn / lệnh nhỏ theo % KL khớp liên tục. */
  large20Pct: number | null;
  small20Pct: number | null;
  bigSmallSplit: boolean;
  /** HMM phiên mới nhất: "ACC" ≥ 0,5 · "DIST" ≤ −0,5 · null. */
  hmm: "ACC" | "DIST" | null;
  netIntent: number | null;
}

export function flowStateView(series: FlowSeriesDay[] | null | undefined): FlowStateView | null {
  if (!series?.length) return null;
  const s = [...series].sort((a, b) => (a.date < b.date ? -1 : 1));
  const days = s.map((d) => ({ date: d.date, state: classifyFlowDay(d) }));
  const latest = days[days.length - 1];
  const b = latest.state?.bias ?? 0;
  let streak = 0, lastFlipDate: string | null = null;
  if (b !== 0) {
    const bias = (i: number) => days[i].state?.bias ?? 0;
    while (streak < days.length && bias(days.length - 1 - streak) === b) streak++;
    // Đổi chiều: phiên gần nhất phía trước chuỗi có nghiêng NGƯỢC dấu (bỏ qua phiên nghiêng 0 / thiếu).
    for (let i = days.length - 1 - streak; i >= 0; i--) if (bias(i) === -b) { lastFlipDate = days[i].date; break; }
  }
  let cv = 0, lg = 0, sm = 0, ok = 0;
  for (const d of s) if (fin(d.continuousVolume) && d.continuousVolume > 0 && fin(d.largeDelta) && fin(d.smallDelta)) { cv += d.continuousVolume; lg += d.largeDelta; sm += d.smallDelta; ok++; }
  const large20Pct = ok >= 5 && cv > 0 ? lg / cv : null, small20Pct = ok >= 5 && cv > 0 ? sm / cv : null;
  const ni = s[s.length - 1].netIntent;
  return {
    latest, latestInputs: s[s.length - 1], days, streak, lastFlipDate, large20Pct, small20Pct,
    bigSmallSplit: fin(large20Pct) && fin(small20Pct) && Math.abs(large20Pct) >= 0.01 && Math.abs(small20Pct) >= 0.01 && Math.sign(large20Pct) !== Math.sign(small20Pct),
    hmm: !fin(ni) ? null : ni >= 0.5 ? "ACC" : ni <= -0.5 ? "DIST" : null, netIntent: fin(ni) ? ni : null,
  };
}

/** Vị trí đóng cửa trong biên độ nến: −1 = đáy, +1 = đỉnh (CLV). null khi nến không có biên độ. */
export function closeLocation(b: { high: number; low: number; close: number } | null | undefined): number | null {
  if (!b || !fin(b.high) || !fin(b.low) || !fin(b.close) || b.high <= b.low) return null;
  return ((b.close - b.low) - (b.high - b.close)) / (b.high - b.low);
}
