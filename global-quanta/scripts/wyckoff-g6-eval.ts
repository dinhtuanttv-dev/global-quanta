// Wyckoff Pro · G6 — độ đúng của "giống sơ đồ theo đường giá" trên BỘ NHÃN G4 (chỉ trong mẫu, chỉ mô tả).
//   Với mỗi cấu trúc nhãn đã rõ kiểu (đã xong): đường giá đóng cửa từ start tới end, biên nhãn, pha cuối. Lọc mẫu CHỈ theo chiều
//   điểm dừng (không cho biết phía) → mẫu giống nhất có đúng phía (mua / bán) và đúng số sơ đồ không? So với đoán theo đa số.
//   npx vite-node scripts/wyckoff-g6-eval.ts [histDir]
import fs from "node:fs";
import path from "node:path";
import g4a from "../src/lib/quant-core/wyckoffPro/gold/wp0.g4.gold.json";
import g4b from "../src/lib/quant-core/wyckoffPro/gold/wp0s2.g4.gold.json";
import { sideOf, type WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { rankShapes } from "../src/lib/quant-core/wyckoffPro/shape";
import { WYCKOFF_SCHEMATICS } from "../src/lib/quant-core/wyckoffPro/schematics";
import type { ProPhase } from "../src/lib/quant-core/wyckoffPro/engine";

const HIST = process.argv[2];
async function rows(sym: string, tf: string): Promise<(string | number)[][]> {
  if (HIST) return JSON.parse(fs.readFileSync(path.join(HIST, `${sym}_${tf}.json`), "utf8")).rows;
  return (await (await fetch(`https://gateway-production-1da0.up.railway.app/api/market/elliott/history?symbol=${sym}&tf=${tf}`)).json()).rows;
}
async function main() {
  for (const mode of ["full", "preD"] as const) for (const tf of ["D", "W"] as const) {
    let schMaj = { 1: 0, 2: 0 } as Record<number, number>;
    let n = 0, sideOk = 0, schOk = 0, schN = 0, majSide = 0; const sims: number[] = []; const sideCount = { long: 0, short: 0 };
    for (const G of [g4a, g4b] as unknown as WyGoldSet[]) for (const sy of G.symbols) {
      const f = sy.frames[tf]; const r = await rows(sy.symbol, tf);
      for (const s of f.structures) {
        const side = sideOf(s.kind);
        if (!side || !s.end || s.end > f.inSampleUntil) continue;
        // full = cả cấu trúc (đã chứa cú phá vỡ → biết kết cục, chỉ để đối chiếu); preD = chỉ tới TRƯỚC Phase D (chưa biết phía).
        const dFrom = s.phases.find((p) => p.phase === "D")?.from;
        if (mode === "preD" && !dFrom) continue;
        const stopAt = mode === "preD" ? dFrom! : s.end!;
        const closes = r.filter((x) => x[0] >= s.start && (mode === "preD" ? x[0] < stopAt : x[0] <= stopAt)).map((x) => +x[4]);
        const stopped = s.events.some((e) => e.type === "SC") ? "down" : s.events.some((e) => e.type === "BC") ? "up" : null;
        if (!stopped) continue;
        const phase = (mode === "preD" ? [...s.phases].filter((p) => p.from < stopAt).pop()!.phase : s.phases[s.phases.length - 1].phase) as ProPhase;
        const best = rankShapes({ closes, support: s.support, resistance: s.resistance, phase, done: mode === "full", stopped, side: null, schematic: null })[0];
        if (!best) continue;
        n++; sideCount[side]++; sims.push(best.similarity);
        const t = WYCKOFF_SCHEMATICS.find((x) => x.id === best.id)!;
        if (t.side === side) sideOk++;
        if (s.schematic) { schN++; schMaj[s.schematic]++; if (t.schematic === s.schematic) schOk++; }
      }
    }
    majSide = Math.max(sideCount.long, sideCount.short);
    sims.sort((a, b) => a - b);
    console.log(`[${mode === "full" ? "cả cấu trúc — biết kết cục" : "trước Phase D"}] ${tf}: ${n} cấu trúc nhãn đã xong (trong mẫu) · đúng phía ${sideOk}/${n} = ${Math.round((100 * sideOk) / n)}% (đoán đa số ${Math.round((100 * majSide) / n)}%) · đúng số sơ đồ ${schOk}/${schN} = ${Math.round((100 * schOk) / schN)}% (đoán đa số ${Math.round((100 * Math.max(schMaj[1], schMaj[2])) / schN)}%) · độ giống trung vị ${sims[sims.length >> 1]}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
