// @gq/quant-core · cycle3d v1.3 — Elliott (đặc tả mục 4.5): chỉ HIỂN THỊ, votes = false. Đọc ảnh chụp ew-v4 từ chuỗi ngày.
// Bậc Tuần cao nhất -> khung W; bậc Ngày thấp nhất -> khung D; khung M không có.
import { snapshotFromDaily } from "../../elliott/v4/liveLedger";
import type { Bar } from "../../math";
import { fromElliottDir } from "../../phaseCore/canonical";
import type { Cycle3DView, Frame } from "../core/contract";
import { nz, unclear } from "./common";

export function elliottViews(symbol: string, daily: Bar[]): Cycle3DView[] {
  let snap: ReturnType<typeof snapshotFromDaily> = null;
  try { snap = snapshotFromDaily(symbol, daily.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }))); }
  catch { snap = null; }
  const ver = snap?.version ?? "ew-v4";
  const pick = (frame: "W" | "D"): Cycle3DView => {
    const rows = (snap?.rows ?? []).filter((r) => r.frame === (frame === "W" ? "Tuần" : "Ngày") && r.token);
    const r = frame === "W" ? rows[0] : rows[rows.length - 1];
    if (!r) return unclear("elliott", ver, frame, "KHONG_CO_DEM_SONG", false);
    return { school: "elliott", ruleVersion: ver, frame, barIndex: daily.length - 1, barDate: daily[daily.length - 1].date, x: null, y: null, z: null,
      state: fromElliottDir(r.dir), nativeLabel: `${r.degree} ${r.token}`, window: null, invalidation: nz(r.invalidation ?? NaN),
      confidence: snap?.guide ? snap.guide.ok / Math.max(1, snap.guide.total) : 0.5, status: "MO_TA", votes: false, warnings: ["CHI_HIEN_THI"] };
  };
  return [unclear("elliott", ver, "M" as Frame, "KHUNG_KHONG_HO_TRO", false), pick("W"), pick("D")];
}
