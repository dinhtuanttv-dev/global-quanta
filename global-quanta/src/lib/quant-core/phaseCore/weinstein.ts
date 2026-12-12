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
