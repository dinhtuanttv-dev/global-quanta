// @gq/quant-core · Lõi pha chung — MỘT bộ Weinstein cho cả dự án: stageSeries của mtf3 (EMA50/MA200 trên khung D, W, M).
// Cổng 0 v0.4 (cong0/weinstein.ts) đã đọc đúng nguồn này; cycle3d v1.3 cũng đọc nguồn này thay vì tự tính (đặc tả v1.3, mục 4.1).
// Nhân quả: khung W/M chỉ dùng nến tuần / tháng đã đóng trước phiên (closedIndex của mtf3).
import type { Bar } from "../math";
import { ribbon3, type Ribbon3 } from "../mtf3/ribbon";
import { stageSeries } from "../mtf3/structure";
import { fromStage4, type CanonicalState, type Stage4 } from "./canonical";

export type Frame = "D" | "W" | "M";
export interface StageOnDaily { stage: Stage4[]; age: number[]; state: CanonicalState[] }

/** Giai đoạn của khung `frame` chiếu về từng phiên ngày. age = số nến của khung đó đã ở giai đoạn hiện tại. */
export function stagesOnDaily(daily: Bar[], frame: Frame, r: Ribbon3 = ribbon3(daily)): StageOnDaily {
  if (frame === "D") {
    const s = stageSeries(r.D);
    return { stage: s.stage, age: s.stageAge, state: s.stage.map(fromStage4) };
  }
  const s = stageSeries(frame === "W" ? r.W : r.M), idx = frame === "W" ? r.wIdx : r.mIdx;
  const stage = idx.map((j) => (j >= 0 ? s.stage[j] : ("NA" as Stage4)));
  return { stage, age: idx.map((j) => (j >= 0 ? s.stageAge[j] : 0)), state: stage.map(fromStage4) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Quy tắc Weinstein cổ điển trên MA30 tuần (Weinstein 1988), "w30-1.0". Lý do có mặt: stageSeries của mtf3 cần MA200 tuần (≈ 4 năm
// nến tuần), trong khi kho nến của Gateway chỉ nạp 1096 ngày lịch (≈ 156 tuần). Ở độ sâu đó giai đoạn mtf3 khung W luôn là NA.
// Tham số TAM: phải chốt trên dev 2012–2020 trước khi khóa đăng ký; không chọn theo tập khóa.
export const W30 = Object.freeze({ ma: 30, slopeLen: 4, flat: 0.01, confirm: 2, version: "w30-1.0" });

/** Giai đoạn theo MA30 tuần trên chuỗi tuần (chỉ nên truyền tuần đã đóng). Kết quả tại j chỉ phụ thuộc tuần 0..j. */
export function stagesMa30(weekly: Bar[], p = W30): { stage: Stage4[]; age: number[]; ma: number[] } {
  const n = weekly.length, ma = new Array<number>(n).fill(NaN), stage = new Array<Stage4>(n).fill("NA"), age = new Array<number>(n).fill(0);
  let sum = 0;
  for (let j = 0; j < n; j++) { sum += weekly[j].close; if (j >= p.ma) sum -= weekly[j - p.ma].close; if (j >= p.ma - 1) ma[j] = sum / p.ma; }
  let cur: Stage4 = "NA", a = 0, cand: Stage4 | null = null, candN = 0, lastTrend: Stage4 = "NA";
  for (let j = 0; j < n; j++) {
    const m = ma[j], mp = j >= p.slopeLen ? ma[j - p.slopeLen] : NaN, c = weekly[j].close;
    let raw: Stage4 = "NA";
    if (Number.isFinite(m) && Number.isFinite(mp) && mp > 0) {
      const slope = (m - mp) / mp;
      if (slope > p.flat && c > m) raw = "S2";
      else if (slope < -p.flat && c < m) raw = "S4";
      else { const lt = lastTrend as Stage4; raw = lt === "S2" || lt === "S3" ? "S3" : lt === "S4" || lt === "S1" ? "S1" : c >= m ? "S1" : "S3"; }
    }
    if (raw === "NA") { stage[j] = cur; age[j] = a; continue; }
    if (cur === "NA") { cur = raw; a = 1; cand = null; candN = 0; }
    else if (raw === cur) { a++; cand = null; candN = 0; }
    else { if (raw === cand) candN++; else { cand = raw; candN = 1; } if (candN >= p.confirm) { cur = raw; a = candN; cand = null; candN = 0; } else a++; }
    if (cur === "S2" || cur === "S4") lastTrend = cur; else if (cur === "S1" || cur === "S3") lastTrend = cur;
    stage[j] = cur; age[j] = a;
  }
  return { stage, age, ma };
}
