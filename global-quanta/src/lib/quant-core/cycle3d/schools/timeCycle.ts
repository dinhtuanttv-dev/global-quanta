// @gq/quant-core · cycle3d v1.3 — trường phái chu kỳ thời gian (đặc tả mục 4.4), khung W và D (M = KHONG_RO).
// Cửa sổ đáy kế tiếp chỉ được ghi ra khi H-ENS-3 đạt (DA_KIEM_DINH); trước đó window = null và ghi cảnh báo.
import type { Bar } from "../../math";
import type { EvidenceLevel } from "../../phaseCore/evidence";
import type { Cycle3DView, SchoolInput } from "../core/contract";
import type { Cycle3DConfig } from "../core/config";
import { nz, unclear } from "./common";
import { timeCycleLast, type TimeCycleParams } from "./timeCycleCore";

const VERSION = "tc-1.3.0";

function view(bars: Bar[], frame: "W" | "D", p: TimeCycleParams, windowStatus: EvidenceLevel): Cycle3DView {
  if (!bars.length) return unclear("timeCycle", VERSION, frame, "CHUA_DU_DU_LIEU");
  const i = bars.length - 1, b = timeCycleLast(bars.map((x) => x.close), p)!;
  const warnings: string[] = [];
  if (b.period == null) warnings.push("CHUA_DU_DU_LIEU");
  else if (b.state === "KHONG_RO") warnings.push("CHU_KY_YEU");
  let window: Cycle3DView["window"] = null;
  if (b.nextTrough) {
    if (windowStatus === "DA_KIEM_DINH") {
      const step = frame === "W" ? 7 : 1.4; // quy đổi chỉ số nến sang ngày lịch (xấp xỉ, chỉ để hiển thị)
      const d0 = Date.parse(`${bars[i].date.slice(0, 10)}T00:00:00Z`);
      const at = (k: number) => new Date(d0 + Math.round((k - i) * step) * 86_400_000).toISOString().slice(0, 10);
      window = { from: at(b.nextTrough.fromIndex), to: at(b.nextTrough.toIndex), prob: null };
    } else warnings.push("CUA_SO_AN_CHUA_KIEM_DINH");
  }
  return { school: "timeCycle", ruleVersion: VERSION, frame, barIndex: i, barDate: bars[i].date,
    x: nz(b.x ?? NaN), y: nz(b.y ?? NaN), z: nz(b.z), state: b.state,
    nativeLabel: b.phaseDeg == null ? "—" : `φ=${Math.round(b.phaseDeg)}° P=${b.period}`, window, invalidation: null,
    confidence: nz(b.strength) ?? 0, status: "MO_TA", votes: true, warnings };
}

export function timeCycleViews(input: SchoolInput, cfg: Cycle3DConfig, windowStatus: EvidenceLevel): Cycle3DView[] {
  return [unclear("timeCycle", VERSION, "M", "KHUNG_KHONG_HO_TRO"),
    view(input.weekly.slice(0, input.wClosed + 1), "W", cfg.timeCycle.W, windowStatus),
    view(input.daily, "D", cfg.timeCycle.D, windowStatus)];
}
