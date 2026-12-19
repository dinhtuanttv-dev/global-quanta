// T-066 GĐ2: phát lại tiền tố trên DỮ LIỆU THẬT cho engine mẫu hình SEPA (VCP + các nền: cốc, nền phẳng, 3-C, cờ cao, nền đầu tiên).
// Kết quả quét tại t trên chuỗi ĐẦY ĐỦ phải trùng kết quả trên chuỗi CẮT tại t. Snapshot 2026-12-15 cắt 2024-12-31. Mô tả, chưa kiểm định.
// Dùng: node oracle-real-sepa.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { prepareSepa, scanVcp, scanAllBases } = await import(pathToFileURL(path.join(B, "sepa/index.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers.slice(0, Number(process.env.N ?? 60));
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const norm = (x) => JSON.stringify(x, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v));
const ENG = { vcp: (S, t) => scanVcp(S, t), bases: (S, t) => scanAllBases(S, t) };
const res = Object.fromEntries(Object.keys(ENG).map((k) => [k, { probes: 0, withResult: 0, diff: 0, byName: {}, examples: [] }]));
for (const sym of tickers) {
  const bars = load(sym).slice(-750); if (bars.length < 700) continue;
  const full = prepareSepa(bars);
  for (let t = bars.length - 330; t < bars.length; t += 7) {
    const pre = prepareSepa(bars.slice(0, t + 1));
    for (const [k, run] of Object.entries(ENG)) {
      const r = res[k]; r.probes++;
      const a = run(full, t), b = run(pre, t);
      const list = Array.isArray(a) ? a : a ? [a] : [];
      if (list.some((p) => p?.detected)) r.withResult++;
      for (const p of list) if (p?.detected) r.byName[p.name] = (r.byName[p.name] ?? 0) + 1;
      if (norm(a) !== norm(b)) { r.diff++; if (r.examples.length < 4) r.examples.push({ sym, t: bars[t].date }); }
    }
  }
}
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(path.join(process.argv[2], "oracle-real-sepa.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
