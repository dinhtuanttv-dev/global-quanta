// T-235 kiểm sau PR 3–5: mã TẦNG 1 ĐANG CHẠY (computeTier1, cửa sổ ≤ 750 nến D đã đóng như prop `bars` của TVChartPanel)
// so với LUẬT ĐO viết độc lập (measure.mjs) trên TOÀN lịch sử tới cùng ngày t. Dữ liệu thật, chỉ nến ≤ 2021-12-31.
// Không đo lợi suất, không chỉnh tham số — chỉ kiểm mã giao diện khớp phép đo đã công bố.
// Chạy: npx vite-node docs/ta-brief-t235/bt/parity-tier1.ts [bước, mặc định 40]
import fs from "node:fs";
import { analyze3, context3At } from "../../../src/lib/quant-core/mtf3/frame";
import { wyckoffProScreen } from "../../../src/lib/quant-core/wyckoffPro/screen";
import { computeTier1, type Dir } from "../../../src/lib/ta-command-center/brief/tier1";
import { gatewayLines } from "../../../src/lib/ta-command-center/brief/gateway";

const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2021-12-31", WIN = 750, STEP = Number(process.argv[2] ?? 40);
const tick: string[] = JSON.parse(fs.readFileSync(`${SNAP}/universe.json`, "utf8")).tickers;

// ---- luật đo, viết lại độc lập theo chú thích LUẬT CHỐT của measure.mjs
const stageRule = (s: string): Dir => (s === "S2" ? "up" : s === "S4" ? "down" : s === "NA" ? "none" : "neutral");
const wyRule = (scr: ReturnType<typeof wyckoffProScreen>): Dir => {
  const f = scr?.D; if (!f || f.status === "failed") return "neutral";
  return f.side === "long" ? "up" : f.side === "short" ? "down" : "neutral";
};
function pvRule(bars: { close: number; volume: number }[], ema50: number[], t: number): Dir {
  if (t + 1 < 60 || !Number.isFinite(ema50[t])) return "none";
  let v20 = 0, v60 = 0; for (let k = 0; k < 60; k++) { const v = Number(bars[t - k].volume) || 0; v60 += v; if (k < 20) v20 += v; }
  const vr = (v20 / 20) / (v60 / 60); if (!Number.isFinite(vr)) return "none";
  const c = bars[t].close; return vr >= 1 && c > ema50[t] ? "up" : vr >= 1 && c < ema50[t] ? "down" : "neutral";
}

const G = ["structure", "wyckoff", "pricevol"] as const;
const mis: Record<string, number> = { structure: 0, wyckoff: 0, pricevol: 0, count: 0, gwSelf: 0 };
const ex: Record<string, string[]> = { structure: [], wyckoff: [], pricevol: [] };
const dist: Record<string, Record<Dir, number>> = Object.fromEntries(G.map((g) => [g, { up: 0, down: 0, neutral: 0, none: 0 }]));
let n = 0, syms = 0; const t0 = Date.now();
for (const s of tick) {
  const j = JSON.parse(fs.readFileSync(`${SNAP}/stocks/${s}.json`, "utf8"));
  const bars = j.rows.filter((r: { date: string }) => r.date <= CUT).map((r: Record<string, number>) => ({ date: r.date as unknown as string, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume }));
  if (bars.length < WIN + 260) continue; syms++;
  const full = analyze3(bars);
  for (let t = WIN + 200; t < bars.length; t += STEP) {
    const win = bars.slice(t - WIN + 1, t + 1);
    const got = computeTier1(win);
    const want: Record<string, Dir> = {
      structure: stageRule(context3At(full, t).D.stage), wyckoff: wyRule(wyckoffProScreen(bars.slice(0, t + 1))), pricevol: pvRule(bars, full.D.r.ema50, t),
    };
    n++;
    G.forEach((g, i) => {
      const d = got.groups[i].dir; dist[g][d]++;
      if (d !== want[g]) { mis[g]++; if (ex[g].length < 5) ex[g].push(`${s} ${bars[t].date} bản tin=${d} đo=${want[g]}`); }
    });
    const up = got.groups.filter((x) => x.dir === "up").length, dn = got.groups.filter((x) => x.dir === "down").length;
    if (up !== got.up || dn !== got.down || got.up + got.down + got.neutral !== got.coverage) mis.count++;
    // PR 3: Gateway tính cùng engine trên toàn lịch sử -> gatewayLines phải ghi "khớp cục bộ" khi giai đoạn trùng.
    const ctx = context3At(full, t);
    const gl = gatewayLines(got, { state: "ok", data: { symbol: s, asOf: bars[t].date, structure: { context: { D: { ...ctx.D, date: bars[t].date }, W: ctx.W, M: ctx.M } } } } as never, { state: "off" }, { state: "off" });
    if ((ctx.D.stage === got.dStage) !== /khớp cục bộ/.test(gl.structure ?? "")) mis.gwSelf++;
  }
}
const pct = (k: string) => +(mis[k] / n * 100).toFixed(3);
console.log(JSON.stringify({ cut: CUT, window: WIN, step: STEP, syms, points: n, mismatchPct: { structure: pct("structure"), wyckoff: pct("wyckoff"), pricevol: pct("pricevol") }, countErrors: mis.count, gatewayCompareErrors: mis.gwSelf, dist, examples: ex, seconds: Math.round((Date.now() - t0) / 1000) }, null, 1));
