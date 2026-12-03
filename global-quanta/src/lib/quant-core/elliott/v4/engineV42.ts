// Elliott Pro v4 · EW4 — engine v4.2 = cây v4.1 (từ trên xuống + chung Tuần -> Ngày) + điểm theo hướng dẫn (guidelines.ts).
//   λ (GUIDE_LAMBDA) chọn trên phần trong mẫu + dữ liệu giả, chốt TRƯỚC khi chấm ngoài mẫu (docs/elliott-pro-v4/08).
import type { ElliottCandle } from "../elliottGet.js";
import { GUIDE_WEIGHTS_V1, guidelineScorer } from "./guidelines";
import { buildJoint } from "./jointParse";
import { buildScaleTree } from "./scaleTree";

export const WAVE_TREE_V42_VERSION = "ew-v4.2";
/** Chọn 03/12/2026 trong mẫu (λ ∈ {0; 0,5; 1; 2}): 0,5 cho M4 + M5 Tuần tốt nhất, M2 giả tăng nhẹ; Ngày trong mẫu không kém. */
export const GUIDE_LAMBDA = 0.5;

export const buildTreeV42 = (c: ElliottCandle[], lambda = GUIDE_LAMBDA) =>
  buildScaleTree(c, { extra: guidelineScorer(GUIDE_WEIGHTS_V1, lambda), version: WAVE_TREE_V42_VERSION });
export const buildJointV42 = (daily: ElliottCandle[], lambda = GUIDE_LAMBDA) =>
  buildJoint(daily, { extra: guidelineScorer(GUIDE_WEIGHTS_V1, lambda), version: WAVE_TREE_V42_VERSION });
