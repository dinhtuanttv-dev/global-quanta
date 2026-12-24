// Elliott Pro v5 · EV1 — lớp kịch bản cho mỗi cách đếm (I-1) + chấm hai chuẩn so sánh (I-3). Tệp 07: lợi thế của v3 nằm ở bước
//   CHỜ KÍCH HOẠT bằng giá đóng cửa, nên v5 dùng NGUYÊN vòng đời ew-scn-1.0 (không viết luật mới, không đổi thời hạn 60 / 120 phiên).
import type { ElliottCandle } from "../elliottGet.js";
import { evaluateLifecycle, randomWalkHitProb, scenarioFromNode, type EwScenario } from "../v3/scenarios";
import { positionPath, toWaveNode } from "./structure";
import type { CountScenario, WaveCount } from "./types";

/** Kịch bản của một cách đếm: duyệt đường vị trí từ gốc xuống, tối đa 2 (chính = bậc cao nhất có mẫu khớp, phụ = bậc kế). */
export function scenariosForCount(count: WaveCount, symbol = count.symbol): EwScenario[] {
  const path = positionPath(count.structure);
  const out: EwScenario[] = [];
  for (let i = 0; i < path.length && out.length < 2; i++) {
    const parent = i > 0 ? path[i - 1] : null;
    const idx = parent ? parent.children.indexOf(path[i]) : -1;
    const prev = parent && idx > 0 ? parent.children[idx - 1] : null;
    const sc = scenarioFromNode(toWaveNode(path[i]), prev ? toWaveNode(prev) : null, out.length ? "secondary" : "primary", symbol);
    if (sc && !out.some((x) => x.id === sc.id)) out.push({ ...sc, provisional: false });
  }
  return out;
}

/** Trạng thái hiện tại của kịch bản, tính từ `fromTime` (mặc định: ngày của điểm neo cuối — khi kịch bản bắt đầu tồn tại). */
export function evaluateCountScenarios(count: WaveCount, bars: ElliottCandle[], fromTime?: string): CountScenario[] {
  return scenariosForCount(count).map((sc) => {
    const from = fromTime ?? sc.anchors[sc.anchors.length - 1].time;
    const lc = evaluateLifecycle(sc, bars, from);
    return { countId: count.id, scenario: { ...sc, createdAt: from }, state: lc.state, triggerPrice: lc.triggerPrice };
  });
}

export interface LedgerRow { symbol: string; loggedAt: string; dir: 1 | -1; triggerPrice: number | null; target1: number; invalidation: number; outcome: "hit" | "miss" | null }
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

/**
 * Chấm sổ theo HAI chuẩn (I-3): (1) ngẫu nhiên "người đánh bạc phá sản"; (2) GIẢ cùng hình học — giữ tỉ lệ MT1 / vô hiệu so với giá
 * kích hoạt, cùng hướng, đặt ở `k` ngày ngẫu nhiên của CÙNG mã (hạt giống cố định), chạy tối đa `runBars` phiên. t cụm theo mã × tháng.
 */
export function scoreTwoBaselines(rows: LedgerRow[], barsBySym: Map<string, ElliottCandle[]>, opts: { seed?: number; k?: number; runBars?: number; from?: string } = {}) {
  const { seed = 20261224, k = 5, runBars = 120, from = "" } = opts;
  const closed = rows.filter((r) => r.triggerPrice != null && r.outcome);
  let hits = 0, exp = 0, v = 0; const cl = new Map<string, number>();
  for (const r of closed) {
    const p = randomWalkHitProb(r.triggerPrice!, r.target1, r.invalidation), h = r.outcome === "hit" ? 1 : 0;
    hits += h; exp += p; v += p * (1 - p);
    const key = `${r.symbol}|${r.loggedAt.slice(0, 7)}`; cl.set(key, (cl.get(key) ?? 0) + h - p);
  }
  const g = [...cl.values()], m = g.reduce((a, b) => a + b, 0) / (g.length || 1);
  const sd = Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, g.length - 1));
  const n = closed.length;
  const random = { n, hits, hitRate: n ? hits / n : null, expectedRate: n ? exp / n : null, z: v > 0 ? (hits - exp) / Math.sqrt(v) : null,
    clusterT: g.length > 2 && sd > 0 ? m / (sd / Math.sqrt(g.length)) : null, clusters: g.length };
  const R = rng(seed); let ph = 0, pn = 0;
  for (const r of closed) {
    const c = barsBySym.get(r.symbol);
    if (!c?.length) continue;
    const lo = Math.max(0, c.findIndex((b) => String(b.time) >= from));
    const ft = r.target1 / r.triggerPrice!, fi = r.invalidation / r.triggerPrice!, d = r.dir;
    for (let j = 0; j < k; j++) {
      const i0 = lo + Math.floor(R() * Math.max(1, c.length - runBars - 1 - lo));
      const px = c[i0].close, T = px * ft, S = px * fi;
      for (let i = i0 + 1; i < Math.min(c.length, i0 + 1 + runBars); i++) {
        const adv = d > 0 ? c[i].low : c[i].high, fav = d > 0 ? c[i].high : c[i].low;
        if (d * (S - adv) >= 0) { pn++; break; }
        if (d * (fav - T) >= 0) { pn++; ph++; break; }
      }
    }
  }
  const p1 = n ? hits / n : NaN, p0 = pn ? ph / pn : NaN, pp = (hits + ph) / (n + pn || 1);
  const placebo = { realHit: n ? p1 : null, placeboHit: pn ? p0 : null, nPlacebo: pn,
    z: n && pn ? (p1 - p0) / Math.sqrt(pp * (1 - pp) * (1 / n + 1 / pn)) : null };
  return { random, placebo };
}
