// Elliott Pro v5 · EV1 — dựng "Bản đồ cấu trúc sóng" cho một mã: cây ew-v4.2 (chung Tuần -> Ngày) -> bộ cách đếm engine -> gộp vào
//   thư viện cũ (giữ ghim) -> trạng thái vòng đời -> kịch bản ew-scn-1.0 cho từng cách đếm còn hiệu lực. Hàm thuần, không gọi mạng.
import type { ElliottCandle } from "../elliottGet.js";
import { buildJointV42 } from "../v4/engineV42";
import type { ScaleTree } from "../v4/scaleTree";
import { BANDS_V1_HASH } from "./bands";
import { activeCount, engineCounts, isLiveCount, syncLibrary } from "./library";
import { evaluateCountScenarios } from "./scenarios";
import { ELLIOTT_V5_VERSION, type CountScenario, type WaveCount } from "./types";

export interface ElliottMap {
  version: string;
  bandsHash: string;
  symbol: string;
  asOf: string;
  counts: WaveCount[];
  activeId: string | null;
  scenarios: CountScenario[];
  /** Lỗi engine (VD buildJointV42 văng lỗi trên một chuỗi) — bản đồ trống thay vì làm hỏng bảng. */
  error: string | null;
}

export function buildElliottMap(daily: ElliottCandle[], opts: { symbol: string; prev?: WaveCount[]; tree?: ScaleTree | null }): ElliottMap {
  const asOf = daily.length ? String(daily[daily.length - 1].time).slice(0, 10) : "";
  const base: ElliottMap = { version: ELLIOTT_V5_VERSION, bandsHash: BANDS_V1_HASH, symbol: opts.symbol, asOf, counts: opts.prev ?? [], activeId: null, scenarios: [], error: null };
  if (daily.length < 120) return { ...base, error: "Thiếu dữ liệu (< 120 phiên)" };
  let tree: ScaleTree | null;
  try { tree = opts.tree !== undefined ? opts.tree : buildJointV42(daily).daily; }
  catch (e) { return { ...base, error: `Engine lỗi: ${(e as Error).message}` }; }
  const counts = syncLibrary(opts.prev ?? [], engineCounts(tree, opts.symbol), daily, asOf);
  const live = counts.filter((c) => isLiveCount(c) || c.status === "finished").filter((c) => c.rank != null || c.pinned).slice(0, 5);
  const scenarios = live.flatMap((c) => evaluateCountScenarios(c, daily));
  return { ...base, counts, activeId: activeCount(counts)?.id ?? null, scenarios };
}
