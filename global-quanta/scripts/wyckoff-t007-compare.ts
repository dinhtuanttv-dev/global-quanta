// Wyckoff Pro · T-007 (docs/wyckoff-pro/27 §1): so nhãn mù GPT với wp0s3-gold-ai-1 trên 7 mã mẫu.
//   npx vite-node scripts/wyckoff-t007-compare.ts <tệp JSON của GPT>
import fs from "node:fs";
import gold from "../src/lib/quant-core/wyckoffPro/gold/wp0s3.gold.json";
import { sideOf, type WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";

const SAMPLE = ["SSB", "PC1", "PLX", "VIB", "GVR", "CTG", "VRE"];
const END = "2026-12-04";
type S = { symbol: string; tf: "D" | "W"; kind: string; start: string; end: string | null; events: [string, string][]; outcome?: string };
const g = gold as unknown as WyGoldSet;
const raw = fs.readFileSync(process.argv[2], "utf8");
const gpt = (JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)).structures as S[]).filter((s) => SAMPLE.includes(s.symbol));
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;
const iou = (a: S, b: S) => {
  const a1 = a.end ?? END, b1 = b.end ?? END;
  const inter = Math.max(0, days(a.start > b.start ? a.start : b.start, a1 < b1 ? a1 : b1));
  const uni = days(a.start < b.start ? a.start : b.start, a1 > b1 ? a1 : b1);
  return uni > 0 ? inter / uni : 0;
};
const side = (k: string) => sideOf(k as never);
// 16/12: tệp nhãn ghi sự kiện dạng { type, date, price }, GPT trả [type, date] -> chuẩn hoá trước khi so (không đổi cách chấm).
const evs = (s: S): [string, string][] => (s.events as unknown as ([string, string] | { type: string; date: string })[]).map((e) => (Array.isArray(e) ? e : [e.type, e.date]));
const brk = (s: S) => evs(s).find(([t]) => t === "SOS" || t === "SOW");

const out: Record<string, { gold: number; gpt: number; pairs: number; sideN: number; sideOk: number; kindOk: number; brkN: number; brkOk: number }> = {};
const dis: string[] = [];
for (const tf of ["D", "W"] as const) {
  const o = (out[tf] = { gold: 0, gpt: 0, pairs: 0, sideN: 0, sideOk: 0, kindOk: 0, brkN: 0, brkOk: 0 });
  for (const sym of SAMPLE) {
    const G = (g.symbols.find((x) => x.symbol === sym)!.frames[tf].structures as unknown as S[]);
    const P = gpt.filter((x) => x.symbol === sym && x.tf === tf);
    o.gold += G.length; o.gpt += P.length;
    const cand = G.flatMap((a, i) => P.map((b, j) => ({ i, j, v: iou(a, b) }))).filter((x) => x.v >= 0.3).sort((x, y) => y.v - x.v);
    const ui = new Set<number>(), uj = new Set<number>();
    for (const c of cand) {
      if (ui.has(c.i) || uj.has(c.j)) continue;
      ui.add(c.i); uj.add(c.j); o.pairs++;
      const a = G[c.i], b = P[c.j];
      if (a.kind === b.kind) o.kindOk++;
      const sa = side(a.kind), sb = side(b.kind);
      if (sa && sb) { o.sideN++; if (sa === sb) o.sideOk++; else dis.push(`NGƯỢC PHÍA ${sym} ${tf} Claude ${a.kind} ${a.start}→${a.end ?? "mở"} | GPT ${b.kind} ${b.start}→${b.end ?? "mở"}`); }
      const ea = brk(a), eb = brk(b);
      if (ea || eb) {
        o.brkN++;
        const tol = tf === "D" ? 7 : 14; // ≤ 5 phiên ≈ 7 ngày lịch; ≤ 2 tuần
        if (ea && eb && ea[0] === eb[0] && Math.abs(days(ea[1], eb[1])) <= tol) o.brkOk++;
      }
    }
    G.forEach((a, i) => { if (!ui.has(i)) dis.push(`CHỈ CLAUDE ${sym} ${tf} ${a.kind} ${a.start}→${a.end ?? "mở"}`); });
    P.forEach((b, j) => { if (!uj.has(j)) dis.push(`CHỈ GPT ${sym} ${tf} ${b.kind} ${b.start}→${b.end ?? "mở"}`); });
  }
}
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(0)}% (${a}/${b})` : "—");
const tot = Object.values(out).reduce((a, o) => { for (const k of Object.keys(o) as (keyof typeof o)[]) a[k] = (a[k] ?? 0) + o[k]; return a; }, {} as Record<string, number>);
for (const [k, o] of [...Object.entries(out), ["Gộp", tot]] as [string, typeof tot][])
  console.log(`${k}: nhãn Claude ${o.gold}, GPT ${o.gpt} | độ phủ ${pct(o.pairs, o.gold)} | độ chính xác ${pct(o.pairs, o.gpt)} | đồng ý phía ${pct(o.sideOk, o.sideN)} | đồng ý kiểu ${pct(o.kindOk, o.pairs)} | SOS/SOW ${pct(o.brkOk, o.brkN)}`);
const sideR = tot.sideN ? tot.sideOk / tot.sideN : 0, cov = tot.pairs / tot.gold;
console.log(`MỨC (tệp 27): ${sideR >= 0.85 && cov >= 0.6 ? "TIN ĐƯỢC" : sideR < 0.7 || cov < 0.4 ? "KHÔNG DÙNG ĐƯỢC" : "ĐỘ TIN THẤP"}`);
console.log(dis.join("\n"));
