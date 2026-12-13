// @gq/quant-core · Chu kỳ 3D v1.2 — kiểm chứng CY-r1 (đăng ký trước) và ma trận chuyển giai đoạn 13 tuần.
// CY-r1 ĐẠT khi: lợi thế Brier skill ngoài mẫu của mô hình đầy đủ so với mô hình chỉ hình học > 0 và cận dưới KTC 95% > 0,
// lợi thế trong mẫu > 0, ECE(P_up) ≤ 0,05 và có ≥ 300 dòng ngoài mẫu. Ngoài mẫu chỉ được chạy MỘT lần (người gọi tự giữ khoá).
import { brier, brierRows, CLASSES, clusterBootstrap, ece, fitSoftmax, GEOMETRY, predict, type FitOptions, type SoftmaxModel } from "./model";
import type { LedgerRow, Stage, StageRow } from "./types";

export interface CyR1Config { isEnd: string; oosStart: string; minOos?: number; maxEce?: number; seed?: number; fit?: FitOptions; bootstrap?: number }
export interface SkillBlock { n: number; skillFull: number; skillGeometry: number; edge: number }
export interface CyR1Result {
  inSample: SkillBlock; outOfSample: SkillBlock & { edgeCi: { lo: number; hi: number }; eceUp: number };
  verdict: "ĐẠT" | "KHÔNG ĐẠT"; reasons: string[]; model: SoftmaxModel;
}

const labels = (rows: LedgerRow[]) => rows.map((r) => CLASSES.indexOf(r.outcome));
function baseRates(rows: LedgerRow[]): number[] {
  const c = new Array(CLASSES.length).fill(0);
  for (const r of rows) c[CLASSES.indexOf(r.outcome)]++;
  return c.map((v) => v / Math.max(1, rows.length));
}

function skills(train: LedgerRow[], test: LedgerRow[], fit?: FitOptions) {
  const full = fitSoftmax(train, undefined, fit), geo = fitSoftmax(train, GEOMETRY, fit);
  const y = labels(test), base = baseRates(train);
  const ref = brier(test.map(() => base), y);
  const Pf = predict(full, test), Pg = predict(geo, test);
  const sf = 1 - brier(Pf, y) / ref, sg = 1 - brier(Pg, y) / ref;
  return { full, Pf, Pg, y, ref, block: { n: test.length, skillFull: sf, skillGeometry: sg, edge: sf - sg } };
}

export function evaluateCyR1(rows: LedgerRow[], cfg: CyR1Config): CyR1Result {
  const done = rows.filter((r) => r.outcome !== "CENS").sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const is = done.filter((r) => r.date.slice(0, 10) <= cfg.isEnd), oos = done.filter((r) => r.date.slice(0, 10) >= cfg.oosStart);
  if (is.length < 50) throw new Error(`cycle3d.evaluateCyR1: trong mẫu quá ít dòng (${is.length})`);
  // trong mẫu: huấn luyện 70% đầu theo thời gian, chấm 30% sau
  const cut = is[Math.floor(is.length * 0.7)].date;
  const isA = is.filter((r) => r.date < cut), isB = is.filter((r) => r.date >= cut);
  const inS = skills(isA, isB, cfg.fit).block;
  const reasons: string[] = [];
  let outS: CyR1Result["outOfSample"];
  const fullModel = fitSoftmax(is, undefined, cfg.fit);
  if (oos.length) {
    const s = skills(is, oos, cfg.fit);
    const bf = brierRows(s.Pf, s.y), bg = brierRows(s.Pg, s.y);
    const ci = clusterBootstrap(bf.map((v, i) => (bg[i] - v) / s.ref), oos.map((r) => r.date.slice(0, 10)), cfg.bootstrap ?? 2000, cfg.seed ?? 7);
    outS = { ...s.block, edgeCi: { lo: ci.lo, hi: ci.hi }, eceUp: ece(s.Pf.map((p) => p[0]), s.y.map((v) => v === 0)) };
  } else outS = { n: 0, skillFull: NaN, skillGeometry: NaN, edge: NaN, edgeCi: { lo: NaN, hi: NaN }, eceUp: NaN };
  if (!(outS.n >= (cfg.minOos ?? 300))) reasons.push(`ngoài mẫu chỉ có ${outS.n} dòng (< ${cfg.minOos ?? 300})`);
  if (!(outS.edge > 0)) reasons.push("lợi thế ngoài mẫu so với chỉ hình học không dương");
  if (!(outS.edgeCi.lo > 0)) reasons.push("cận dưới KTC 95% của lợi thế không dương");
  if (!(inS.edge > 0)) reasons.push("lợi thế trong mẫu không dương");
  if (!(outS.eceUp <= (cfg.maxEce ?? 0.05))) reasons.push("hiệu chuẩn P_up kém (ECE > 0,05)");
  return { inSample: inS, outOfSample: outS, verdict: reasons.length ? "KHÔNG ĐẠT" : "ĐẠT", reasons, model: fullModel };
}

/** Ma trận chuyển: P(giai đoạn tại t+h | giai đoạn tại t). Chuỗi kết thúc bằng D => mọi t mà t+h vượt cuối được tính là sang D. */
export function transitionMatrix(series: StageRow[][], h = 13): Record<string, Record<string, number>> {
  const counts: Record<string, Record<string, number>> = {};
  for (const rows of series) {
    const endD = rows.length > 0 && rows[rows.length - 1].stage === "D";
    rows.forEach((r, t) => {
      if (r.stage === 0 || r.stage === "D") return;
      let to: Stage | null = null;
      if (t + h < rows.length) to = rows[t + h].stage; else if (endD) to = "D";
      if (to === null || to === 0) return;
      const a = String(r.stage), b = String(to);
      counts[a] ??= {}; counts[a][b] = (counts[a][b] ?? 0) + 1;
    });
  }
  const out: Record<string, Record<string, number>> = {};
  for (const [a, row] of Object.entries(counts)) {
    const tot = Object.values(row).reduce((s, v) => s + v, 0);
    out[a] = Object.fromEntries(Object.entries(row).map(([b, v]) => [b, v / tot]));
  }
  return out;
}
