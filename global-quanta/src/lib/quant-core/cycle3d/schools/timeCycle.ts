// @gq/quant-core · cycle3d v1.3 — trường phái chu kỳ thời gian (đặc tả mục 4.4), khung W và D (M = KHONG_RO).
// Cửa sổ đáy kế tiếp chỉ được ghi ra khi H-ENS-3 đạt (DA_KIEM_DINH); trước đó window = null và ghi cảnh báo.
import type { Bar } from "../../math";
import type { EvidenceLevel } from "../../phaseCore/evidence";
import type { Cycle3DView, SchoolInput } from "../core/contract";
import { windowProbOf, type Cycle3DConfig } from "../core/config";
import { nz, unclear } from "./common";
import { timeCycleLast, type TimeCycleBar, type TimeCycleParams } from "./timeCycleCore";

export interface TimeCycleOpts {
  skipD?: boolean;                               // kiểm định dev chỉ cần khung W: bỏ khung D (tốn nhất)
  trace?: { W?: TimeCycleBar | null };           // nhận thanh chu kỳ W thô (gồm cửa sổ theo chỉ số nến) để chấm H-ENS-3
}

const VERSION = "tc-1.3.0";

function view(bars: Bar[], frame: "W" | "D", p: TimeCycleParams, windowStatus: EvidenceLevel, cfg: Cycle3DConfig, trace?: TimeCycleOpts["trace"]): Cycle3DView {
  if (!bars.length) { if (trace && frame === "W") trace.W = null; return unclear("timeCycle", VERSION, frame, "CHUA_DU_DU_LIEU"); }
  const i = bars.length - 1, b = timeCycleLast(bars.map((x) => x.close), p)!;
  if (trace && frame === "W") trace.W = b;
  const warnings: string[] = [];
  if (b.period == null) warnings.push("CHUA_DU_DU_LIEU");
  else if (b.state === "KHONG_RO") warnings.push("CHU_KY_YEU");
  let window: Cycle3DView["window"] = null;
  if (b.nextTrough) {
    // H-ENS-3 chỉ kiểm cửa sổ khung W, nên khung D không bao giờ hiện cửa sổ (kể cả khi H-ENS-3 đạt).
    if (windowStatus === "DA_KIEM_DINH" && frame === "W") {
      const step = frame === "W" ? 7 : 1.4; // quy đổi chỉ số nến sang ngày lịch (xấp xỉ, chỉ để hiển thị)
      const d0 = Date.parse(`${bars[i].date.slice(0, 10)}T00:00:00Z`);
      const at = (k: number) => new Date(d0 + Math.round((k - i) * step) * 86_400_000).toISOString().slice(0, 10);
      window = { from: at(b.nextTrough.fromIndex), to: at(b.nextTrough.toIndex), prob: windowProbOf(cfg, b.strength) };
    } else warnings.push(frame === "W" ? "CUA_SO_AN_CHUA_KIEM_DINH" : "CUA_SO_D_KHONG_KIEM_DINH");
  }
  return { school: "timeCycle", ruleVersion: VERSION, frame, barIndex: i, barDate: bars[i].date,
    x: nz(b.x ?? NaN), y: nz(b.y ?? NaN), z: nz(b.z), state: b.state,
    nativeLabel: b.phaseDeg == null ? "—" : `φ=${Math.round(b.phaseDeg)}° P=${b.period}`, window, invalidation: null,
    confidence: nz(b.strength) ?? 0, status: "MO_TA", votes: true, warnings };
}

export function timeCycleViews(input: SchoolInput, cfg: Cycle3DConfig, windowStatus: EvidenceLevel, opts: TimeCycleOpts = {}): Cycle3DView[] {
  return [unclear("timeCycle", VERSION, "M", "KHUNG_KHONG_HO_TRO"),
    view(input.weekly.slice(0, input.wClosed + 1), "W", cfg.timeCycle.W, windowStatus, cfg, opts.trace),
    opts.skipD ? unclear("timeCycle", VERSION, "D", "BO_QUA_KHUNG_D") : view(input.daily, "D", cfg.timeCycle.D, windowStatus, cfg)];
}
