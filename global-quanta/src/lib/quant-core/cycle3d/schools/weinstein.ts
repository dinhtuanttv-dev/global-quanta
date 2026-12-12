// @gq/quant-core · cycle3d v1.3 — trường phái Weinstein (đặc tả mục 4.1). Nguồn giai đoạn: MỘT bộ Weinstein của dự án (phaseCore/weinstein,
// tức stageSeries của mtf3). X = tuổi giai đoạn / trung vị (TAM, chọn trên dev). Vô hiệu = MA30 tuần. Cửa sổ Kaplan–Meier chưa có
// (cần bảng lập trên dev) nên window = null kèm cảnh báo.
import { ribbon3 } from "../../mtf3/ribbon";
import { sma } from "../../mtf3/series";
import { stagesMa30, stagesOnDaily, W30 } from "../../phaseCore/weinstein";
import { fromStage4 } from "../../phaseCore/canonical";
import { MTF3_VERSION } from "../../mtf3/version";
import type { Cycle3DView, Frame, SchoolInput } from "../core/contract";
import type { Cycle3DConfig } from "../core/config";
import { clip, nz } from "./common";

export function weinsteinViews(input: SchoolInput, cfg: Cycle3DConfig): Cycle3DView[] {
  const r = ribbon3(input.daily), t = input.daily.length - 1;
  const ma30w = sma(input.weekly.map((b) => b.close), 30);
  const inval = input.wClosed >= 0 ? nz(ma30w[input.wClosed]) : null;
  const wk = input.weekly.slice(0, input.wClosed + 1), w30 = cfg.weinsteinW === "ma30" ? stagesMa30(wk) : null;
  return (["M", "W", "D"] as Frame[]).map((frame) => {
    if (frame === "W" && w30) {
      const j = input.wClosed, stage = j >= 0 ? w30.stage[j] : "NA", m = j >= 0 ? w30.ma[j] : NaN, atr = j >= 0 ? r.W.atr[j] : NaN;
      const close = j >= 0 ? wk[j].close : NaN;
      return { school: "weinstein" as const, ruleVersion: W30.version, frame, barIndex: j, barDate: j >= 0 ? wk[j].date : null,
        x: stage === "NA" ? null : nz(clip(w30.age[j] / cfg.weinsteinMedianAge.W, 0, 1)),
        y: Number.isFinite(close) && Number.isFinite(m) && atr > 0 ? nz(clip((close - m) / (3 * atr), -1, 1)) : null,
        z: null, state: fromStage4(stage), nativeLabel: stage, window: null, invalidation: nz(m), confidence: stage === "NA" ? 0 : 1,
        status: "MO_TA" as const, votes: true, warnings: stage === "NA" ? ["CHUA_CO_BANG_KM", "CHUA_DU_DU_LIEU"] : ["CHUA_CO_BANG_KM"] };
    }
    const s = stagesOnDaily(input.daily, frame, r);
    const stage = s.stage[t] ?? "NA", age = s.age[t] ?? 0;
    const series = frame === "D" ? r.D : frame === "W" ? r.W : r.M;
    const bi = frame === "D" ? t : frame === "W" ? r.wIdx[t] : r.mIdx[t];
    const close = bi >= 0 ? series.bars[bi].close : NaN, ma200 = bi >= 0 ? series.ma200[bi] : NaN, atr = bi >= 0 ? series.atr[bi] : NaN;
    const warnings = ["CHUA_CO_BANG_KM"];
    if (stage === "NA") warnings.push("CHUA_DU_DU_LIEU");
    return {
      school: "weinstein", ruleVersion: `mtf3-${MTF3_VERSION}`, frame, barIndex: bi, barDate: bi >= 0 ? series.bars[bi].date : null,
      x: stage === "NA" ? null : nz(clip(age / cfg.weinsteinMedianAge[frame], 0, 1)),
      y: Number.isFinite(close) && Number.isFinite(ma200) && atr > 0 ? nz(clip((close - ma200) / (3 * atr), -1, 1)) : null,
      z: null, state: s.state[t] ?? "KHONG_RO", nativeLabel: stage, window: null,
      invalidation: frame === "W" ? inval : null, confidence: stage === "NA" ? 0 : 1, status: "MO_TA", votes: true, warnings,
    };
  });
}
