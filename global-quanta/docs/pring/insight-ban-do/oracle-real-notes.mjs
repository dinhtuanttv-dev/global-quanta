// T-066 GĐ2: phát lại tiền tố trên DỮ LIỆU THẬT cho CAN SLIM (cốc tay cầm v2), IHS (vai đầu vai ngược), Base Breakout v2.
// Với mỗi mã và t mẫu: kết quả quét trên chuỗi ĐẦY ĐỦ phải trùng kết quả trên chuỗi CẮT tại t. Snapshot 2026-12-15 cắt 2024-12-31. Mô tả, chưa kiểm định.
// Dùng: node oracle-real-notes.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const imp = (f) => import(pathToFileURL(path.join(B, f)).href);
const { prepareCs } = await imp("canSlimV2.js"); const { scanCupHandleV2 } = await imp("cupHandleV2.js");
const { prepareIhs, scanIhs } = await imp("ihsV1.js"); const { prepareV2, evaluateV2 } = await imp("baseBreakoutV2.js");
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers.slice(0, Number(process.env.N ?? 60));
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const ENG = {
  cup: { prep: prepareCs, run: (S, t) => scanCupHandleV2(S, t) },
  ihs: { prep: (b) => prepareIhs(b), run: (S, t) => scanIhs(S, t) },
  base: { prep: prepareV2, run: (S, t) => evaluateV2(S, t, {}) },
};
const res = Object.fromEntries(Object.keys(ENG).map((k) => [k, { probes: 0, withResult: 0, byStatus: {}, diff: 0, examples: [] }]));
for (const sym of tickers) {
  const bars = load(sym).slice(-750); if (bars.length < 700) continue;
  const full = Object.fromEntries(Object.entries(ENG).map(([k, e]) => [k, e.prep(bars)]));
  for (let t = bars.length - 330; t < bars.length; t += 7) {
    for (const [k, e] of Object.entries(ENG)) {
      const r = res[k]; r.probes++;
      const a = e.run(full[k], t), b = e.run(e.prep(bars.slice(0, t + 1)), t);
      const st = a?.status ?? a?.pattern?.status ?? "none"; if (a?.status) { r.withResult++; r.byStatus[st] = (r.byStatus[st] ?? 0) + 1; }
      if (JSON.stringify(a) !== JSON.stringify(b)) { r.diff++; if (r.examples.length < 4) r.examples.push({ sym, t: bars[t].date, a: a?.status ?? null, b: b?.status ?? null }); }
    }
  }
}
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(path.join(process.argv[2], "oracle-real-notes.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
