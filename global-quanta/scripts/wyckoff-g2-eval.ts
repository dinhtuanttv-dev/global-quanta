// Wyckoff Pro · G2 — đo chú thích nhân quả (annotate.ts) so với bộ nhãn G4, CHỈ PHẦN TRONG MẪU, chỉ mô tả.
//   npx vite-node scripts/wyckoff-g2-eval.ts [histDir]
//   Khớp: cùng loại, lệch ≤ tol nến (Ngày 5, Tuần 2), mỗi nhãn khớp tối đa 1 chú thích. So thêm mốc: LPS/LPSY của chính engine.
import fs from "node:fs";
import path from "node:path";
import g4a from "../src/lib/quant-core/wyckoffPro/gold/wp0.g4.gold.json";
import g4b from "../src/lib/quant-core/wyckoffPro/gold/wp0s2.g4.gold.json";
import { wyckoffPro } from "../src/lib/quant-core/wyckoffPro/engine";
import { wyckoffAnnotate } from "../src/lib/quant-core/wyckoffPro/annotate";
import type { WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import type { Bar } from "../src/lib/quant-core/math";

const HIST = process.argv[2];
const BASE = "https://gateway-production-1da0.up.railway.app";
async function bars(sym: string, tf: "D" | "W", asOf: string): Promise<Bar[]> {
  const j = HIST ? JSON.parse(fs.readFileSync(path.join(HIST, `${sym}_${tf}.json`), "utf8")) : await (await fetch(`${BASE}/api/market/elliott/history?symbol=${sym}&tf=${tf}`)).json();
  return (j.rows as (string | number)[][]).map((x) => ({ date: x[0] as string, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] })).filter((b) => b.date <= asOf);
}

const TYPES = ["PS", "PSY", "JAC", "ICE-break", "Test", "LPS", "LPSY"] as const;
type Cnt = { tp: number; fp: number; fn: number };
const f1 = (c: Cnt) => (c.tp + c.fp + c.fn ? (2 * c.tp) / (2 * c.tp + c.fp + c.fn) : NaN);
const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(100 * x)}%` : "—");

function match(gold: number[], pred: number[], tol: number): Cnt {
  const used = new Set<number>(); let tp = 0;
  for (const g of gold) {
    let best = -1;
    for (let k = 0; k < pred.length; k++) if (!used.has(k) && Math.abs(pred[k] - g) <= tol && (best < 0 || Math.abs(pred[k] - g) < Math.abs(pred[best] - g))) best = k;
    if (best >= 0) { used.add(best); tp++; }
  }
  return { tp, fp: pred.length - tp, fn: gold.length - tp };
}

async function main() {
  for (const tf of ["D", "W"] as const) {
    const tol = tf === "D" ? 5 : 2;
    const tot: Record<string, Cnt> = {}; const eng: Record<string, Cnt> = {};
    let creekN = 0, creekNear = 0;
    for (const G of [g4a, g4b] as unknown as WyGoldSet[]) for (const sy of G.symbols) {
      const f = sy.frames[tf];
      const b = await bars(sy.symbol, tf, G.asOf);
      const res = wyckoffPro(b, tf);
      const ann = wyckoffAnnotate(b, res, tf);
      const di = new Map(b.map((x, i) => [x.date, i]));
      const inS = (d: string) => d >= f.from && d <= f.inSampleUntil;
      for (const t of TYPES) {
        const gold = f.structures.flatMap((s) => s.events).filter((e) => e.type === t && inS(e.date)).map((e) => di.get(e.date)!).filter((x) => x != null);
        const pred = ann.events.filter((e) => e.type === t && inS(e.date)).map((e) => e.index);
        const c = match(gold, pred, tol); const T = (tot[t] ??= { tp: 0, fp: 0, fn: 0 }); T.tp += c.tp; T.fp += c.fp; T.fn += c.fn;
        if (t === "LPS" || t === "LPSY") {
          const ep = res.structures.flatMap((s) => s.events).filter((e) => e.type === t && inS(e.date)).map((e) => e.index);
          const ce = match(gold, ep, tol); const E = (eng[t] ??= { tp: 0, fp: 0, fn: 0 }); E.tp += ce.tp; E.fp += ce.fp; E.fn += ce.fn;
        }
      }
      // Creek: với mỗi cấu trúc gold có creek (trong mẫu), engine có mức creek nào trong ± ¼ chiều cao range, thời gian chồng lấn không?
      for (const s of f.structures) {
        if (s.creek == null || !inS(s.start)) continue;
        creekN++;
        const h = s.resistance - s.support;
        if (ann.levels.some((L) => L.kind === "creek" && L.from >= s.start && (s.end == null || L.from <= s.end) && Math.abs(L.price - s.creek!) <= 0.25 * h)) creekNear++;
      }
    }
    console.log(`\n== ${tf} · trong mẫu · lệch ≤ ${tol} nến ==`);
    console.log("Loại       nhãn  chú thích  khớp  chính xác  độ phủ  F1");
    for (const t of TYPES) { const c = tot[t]; console.log(`${t.padEnd(10)} ${String(c.tp + c.fn).padStart(4)}  ${String(c.tp + c.fp).padStart(9)}  ${String(c.tp).padStart(4)}  ${pct(c.tp / (c.tp + c.fp)).padStart(9)}  ${pct(c.tp / (c.tp + c.fn)).padStart(6)}  ${pct(f1(c))}`); }
    for (const t of ["LPS", "LPSY"]) { const c = eng[t]; console.log(`(engine ${t}: F1 ${pct(f1(c))}, độ phủ ${pct(c.tp / (c.tp + c.fn))})`); }
    console.log(`Creek: ${creekNear}/${creekN} cấu trúc nhãn có mức creek engine trong ± ¼ chiều cao range`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
