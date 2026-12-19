// T-062..T-064: kiểm ngược sau PR1–PR3 (Pring Insight v2: một mô hình, mô phỏng đầy đủ, nhãn tránh nến). Mô tả, chưa kiểm định.
// Dữ liệu: snapshot snap-2026-12-15-v2, cắt 2024-12-31 (không dùng dữ liệu 2025+). Dùng: node check.mjs <thư mục ra>
//   A1  không ngày nào của hình (kể cả trường mới apexDate / curve / breakout.confirmDate / targetsHitAfter) vượt dataAsOf
//   A2  point-in-time: thêm 20 nến, hình đã xác nhận không đổi (trừ outcome, targetsHitAfter)
//   C1  targetsHitAfter tại t0 = phần ≤ t0 của targetsHitAfter tại t1 (tiền tố — không nhìn tương lai)
//   C2  đối chiếu engine: targetsHitAfter tại t1 so với lifecycle.targetsHit của scanPatterns(S1, t1) cùng khoá
//   C3  mục tiêu ≤ 3, đúng chiều và tăng dần theo chiều mô hình; ngày đạt mục tiêu nằm trong (phá vỡ, dataAsOf]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
const { buildPringInsight } = await import(pathToFileURL(path.join(B, "pring/insight.js")).href);
const { insightGeometry } = await import(pathToFileURL(path.join(B, "pring/insightGeometry.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const outDir = process.argv[2];
const res = { samples: 0, patterns: 0, confirmed: 0, withApex: 0, withCurve: 0, withConfirmDate: 0, hitsAny: 0,
  a1: [], a2: [], a2Compared: 0, c1: [], c1Compared: 0, c2Compared: 0, c2Match: 0, c2Diff: [], c3: [] };
const N = Number(process.env.N_TICKERS ?? 60);
for (const sym of tickers.slice(0, N)) {
  const bars = load(sym); if (bars.length < 400) continue;
  const idx = bars.map((b, i) => [b.date, i]).filter(([d]) => d >= "2016-01-01" && d <= "2024-11-15").map(([, i]) => i);
  for (let k = 0; k < 8; k++) {
    const t = idx[Math.floor(((k + 0.5) / 8) * idx.length)]; if (t == null || t < 80 || t + 20 >= bars.length) continue;
    const g0 = buildPringInsight(preparePattern(bars.slice(0, t + 1)), { geometry: insightGeometry }).geometry;
    const S1 = preparePattern(bars.slice(0, t + 21));
    const g1 = buildPringInsight(S1, { geometry: insightGeometry }).geometry;
    res.samples++;
    const engine = scanPatterns(S1, S1.date.length - 1, { includeStale: true, maxOut: 200 });
    for (const [g, tag] of [[g0, "t0"], [g1, "t1"]]) for (const p of g.patterns) {
      if (tag === "t0") { res.patterns++; if (p.apexDate) res.withApex++; if (p.curve) res.withCurve++; if (p.breakout?.confirmDate) res.withConfirmDate++; }
      const ds = [p.startDate, p.endDate, ...p.points.map((x) => x.date), ...p.lines.flatMap((l) => [l.d0, l.d1]), p.breakout?.date, p.breakout?.confirmDate, p.apexDate, p.curve?.startDate, ...(p.targetsHitAfter ?? []).map((h) => h.date)].filter(Boolean);
      if (ds.some((d) => d > g.dataAsOf)) res.a1.push({ sym, t: g.dataAsOf, key: p.key, kind: p.kind });
      const up = p.dir === "bull", T = p.targets.filter(Number.isFinite);
      if (p.targets.length > 3 || T.some((v, i) => i && (up ? v < T[i - 1] : v > T[i - 1]))) res.c3.push({ sym, key: p.key, why: "mục tiêu ngược chiều", T });
      if (tag === "t0" && T.some((v, i) => i && v === T[i - 1])) res.equalTargets = (res.equalTargets ?? 0) + 1; // mô hình Đảo: không có chiều cao -> giao diện chỉ vẽ một mức
      for (const h of p.targetsHitAfter ?? []) if (!(h.date > p.breakout.date && h.date <= g.dataAsOf)) res.c3.push({ sym, key: p.key, why: "ngày đạt", h });
    }
    for (const p of g0.patterns) {
      if (p.kind !== "confirmed") continue;
      res.confirmed++; if (p.targetsHitAfter?.length) res.hitsAny++;
      const q = g1.patterns.find((x) => x.key === p.key && x.kind === "confirmed");
      if (!q) continue;
      res.a2Compared++;
      const strip = ({ outcome, targetsHitAfter, ...x }) => JSON.stringify(x);
      if (strip(p) !== strip(q)) res.a2.push({ sym, key: p.key });
      res.c1Compared++;
      const pre = q.targetsHitAfter.filter((h) => h.date <= g0.dataAsOf);
      if (JSON.stringify(pre) !== JSON.stringify(p.targetsHitAfter)) res.c1.push({ sym, key: p.key, t0: p.targetsHitAfter, t1: q.targetsHitAfter });
    }
    for (const q of g1.patterns) {
      if (q.kind !== "confirmed") continue;
      const e = engine.find((x) => `${x.type}|${x.startDate}|${x.endDate}|${x.dir}` === q.key);
      if (!e) continue;
      res.c2Compared++;
      const a = JSON.stringify(q.targetsHitAfter.map((h) => [h.k, h.date])), b = JSON.stringify((e.targetsHit ?? []).map((h) => [h.k, h.date]));
      if (a === b) res.c2Match++; else res.c2Diff.push({ sym, key: q.key, insight: q.targetsHitAfter, engine: e.targetsHit, state: e.state, failure: e.failure ?? null });
    }
  }
}
fs.writeFileSync(path.join(outDir, "check.json"), JSON.stringify(res, null, 1));
console.error(`mẫu ${res.samples}, mô hình ${res.patterns} (đã xác nhận ${res.confirmed}, có ✓ ${res.hitsAny}; apex ${res.withApex}, cong ${res.withCurve}, ngày xác nhận ${res.withConfirmDate})`);
console.error(`A1 lỗi ${res.a1.length} | A2 so ${res.a2Compared} lỗi ${res.a2.length} | C1 so ${res.c1Compared} lỗi ${res.c1.length} | C2 so ${res.c2Compared} khớp ${res.c2Match} lệch ${res.c2Diff.length} | C3 lỗi ${res.c3.length} (mục tiêu trùng giá, thông tin: ${res.equalTargets ?? 0})`);
