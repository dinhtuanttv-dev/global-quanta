// @gq/quant-core · cycle3d v1.3 — cấu hình một chỗ (đặc tả v1.3 mục 5). Giá trị đánh dấu TAM là tạm: phải chọn lại trên tập dev 2012–2020
// trước khi khóa đăng ký trước. Hash cấu hình đi vào mọi bản ghi để biết kết quả nào tính bằng cấu hình nào.
import { sha256Hex, stableStringify } from "../../cong0/hash";

export const CYCLE3D_RULE_VERSION = "c3d-1.3.0";

import type { TimeCycleParams } from "../schools/timeCycleCore";
export interface Cycle3DConfig {
  groups: string[][];                               // trường phái gộp thành một phiếu (kappa > 0,8 trên dev)
  weinsteinMedianAge: Record<"M" | "W" | "D", number>; // TAM: trung vị độ dài giai đoạn (nến), chọn trên dev
  /** Nguồn giai đoạn Weinstein khung W: "ma30" (cổ điển, cần ≈ 34 tuần) hay "mtf3" (MA200 tuần, cần ≈ 4 năm). Xem phaseCore/weinstein.ts. */
  weinsteinW: "ma30" | "mtf3";
  timeCycle: { W: TimeCycleParams; D: TimeCycleParams }; // minStrength TAM
  wyckoffZWindow: number;
  maLechNhieu: { lookbackW: number; share: number };
  tam: string[];                                    // danh sách khóa còn tạm
}

export const CYCLE3D_CONFIG: Cycle3DConfig = Object.freeze({
  groups: [["weinstein", "cong0"]],
  weinsteinMedianAge: { M: 12, W: 26, D: 60 },
  weinsteinW: "ma30",
  timeCycle: {
    // W: maxPeriod 40, windowMult 1,5 -> khởi động 100 tuần, vừa kho 1096 ngày của Gateway (bản nguyên mẫu 60 × 2 cần 180 tuần).
    W: { minPeriod: 10, maxPeriod: 40, windowMult: 1.5, minStrength: 0.55, minCv: 0.1 },
    D: { minPeriod: 8, maxPeriod: 50, windowMult: 2, minStrength: 0.55, minCv: 0.1 },
  },
  wyckoffZWindow: 5,
  maLechNhieu: { lookbackW: 52, share: 0.3 },
  tam: ["groups", "weinsteinMedianAge", "weinsteinW", "W30 (phaseCore)", "timeCycle.W", "timeCycle.D.minStrength"],
}) as Cycle3DConfig;

export const cycle3dConfigHash = (cfg: Cycle3DConfig = CYCLE3D_CONFIG) => `sha256:${sha256Hex(stableStringify({ v: CYCLE3D_RULE_VERSION, cfg }))}`;
