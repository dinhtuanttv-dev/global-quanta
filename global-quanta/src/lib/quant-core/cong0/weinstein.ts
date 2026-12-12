// @gq/quant-core · Cổng 0 v0.4 — nhãn đối chiếu S1–S4 lấy từ mtf3 (mục 3, PB-14) và cờ PHA-LECH.
// S1–S4 là nhãn đối chiếu để đo H11, không phải nguồn đúng sẵn.
import type { Bar } from "../math";
import { ribbon3 } from "../mtf3/ribbon";
import { stageSeries } from "../mtf3/structure";
import type { Cong0Switches } from "./config";
import type { Phase, Stage4 } from "./types";

export const EXPECTED_STAGE: Record<Exclude<Phase, "P0">, Stage4> = { P1: "S1", P2: "S2", P3: "S2", P4: "S3", P5: "S4", P6: "S4" };

/** Giai đoạn mtf3 cho từng phiên D1. WEINSTEIN_FRAME "W" dùng tuần đã đóng trước phiên (không nhìn trước). */
export function weinsteinStages(daily: Bar[], sw: Pick<Cong0Switches, "WEINSTEIN_FRAME">): Stage4[] {
  const r = ribbon3(daily);
  if (sw.WEINSTEIN_FRAME === "D") return stageSeries(r.D).stage;
  const w = stageSeries(r.W).stage;
  return r.wIdx.map((j) => (j >= 0 ? w[j] : "NA"));
}

/** PHA-LECH khi cả hai hệ đều đọc được và giai đoạn khác giai đoạn kỳ vọng của pha. */
export function phaLech(phase: Phase, stage: Stage4): boolean {
  if (phase === "P0" || stage === "NA") return false;
  return EXPECTED_STAGE[phase] !== stage;
}

export const stageNumber = (s: Stage4): 1 | 2 | 3 | 4 | null => (s === "NA" ? null : (Number(s[1]) as 1 | 2 | 3 | 4));
