// T-060: backtest ngược Pring Insight v2 (xem KE_HOACH_BACKTEST.md — viết trước khi chạy). Mô tả, chưa kiểm định.
// Dùng: node backtest.mjs <shard> <nShards> <thư mục ra>    (phần B + A3/A4 theo shard)
//       node backtest.mjs check <thư mục ra>               (phần A1/A2, mẫu cố định)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const V = await import(pathToFileURL(path.join(B, "pring/validate.js")).href);
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
const { buildPringInsight, INSIGHT } = await import(pathToFileURL(path.join(B, "pring/insight.js")).href);
const { insightGeometry, shapeOf, scenarioOf } = await import(pathToFileURL(path.join(B, "pring/insightGeometry.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31", H = 60, STEP = 5;
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const keyOf = (p) => `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`;

/** Mô phỏng một kịch bản từ phiên t: trả null nếu không kích hoạt. */
function simulate(S, t, dir, trig, tgt, inv, last) {
  const up = dir === "bull";
  let entry = null, ei = null;
  for (let i = t + 1; i <= Math.min(last, t + H); i++) {
    if (entry == null) {
      if (up ? S.C[i] < inv : S.C[i] > inv) return { trig: false, preInvalid: true };
      if (up ? S.C[i] > trig : S.C[i] < trig) { entry = S.C[i]; ei = i; }
      continue;
    }
    const risk = Math.abs(entry - inv);
    if (up ? S.C[i] < inv : S.C[i] > inv) return { trig: true, ei, out: "stop", R: ((S.C[i] - entry) * (up ? 1 : -1)) / risk };
    if (up ? S.H[i] >= tgt : S.L[i] <= tgt) return { trig: true, ei, out: "target", R: ((tgt - entry) * (up ? 1 : -1)) / risk };
  }
  if (entry == null) return { trig: false, preInvalid: false };
  const end = Math.min(last, t + H);
  return { trig: true, ei, out: "expire", R: ((S.C[end] - entry) * (up ? 1 : -1)) / Math.abs(entry - inv) };
}

/** Lệnh đối chứng: vào ngay ở giá đóng cửa phiên j, cùng chiều, cùng % mục tiêu / vô hiệu. */
function control(S, j, dir, tgtPct, invPct, last) {
  const up = dir === "bull", entry = S.C[j];
  const tgt = entry * (1 + (up ? tgtPct : -tgtPct)), inv = entry * (1 - (up ? invPct : -invPct)), risk = entry * invPct;
  for (let i = j + 1; i <= Math.min(last, j + H); i++) {
    if (up ? S.C[i] < inv : S.C[i] > inv) return ((S.C[i] - entry) * (up ? 1 : -1)) / risk;
    if (up ? S.H[i] >= tgt : S.L[i] <= tgt) return ((tgt - entry) * (up ? 1 : -1)) / risk;
  }
  return ((S.C[Math.min(last, j + H)] - entry) * (up ? 1 : -1)) / risk;
}

let seed = 20261219;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

if (process.argv[2] === "check") {
  const outDir = process.argv[3]; const res = { samples: 0, a1: [], a2: [], a2Compared: 0, a4: [] };
  for (const sym of tickers.slice(0, 30)) {
    const bars = load(sym); if (bars.length < 400) continue;
    const idx = bars.map((b, i) => [b.date, i]).filter(([d]) => d >= "2016-01-01" && d <= "2024-11-15").map(([, i]) => i);
    for (let k = 0; k < 8; k++) {
      const t = idx[Math.floor(((k + 0.5) / 8) * idx.length)]; if (t == null || t < 80 || t + 20 >= bars.length) continue;
      const g0 = buildPringInsight(preparePattern(bars.slice(0, t + 1)), { geometry: insightGeometry }).geometry;
      const g1 = buildPringInsight(preparePattern(bars.slice(0, t + 21)), { geometry: insightGeometry }).geometry;
      res.samples++;
      for (const p of g0.patterns) {
        const ds = [p.startDate, p.endDate, ...p.points.map((x) => x.date), ...p.lines.flatMap((l) => [l.d0, l.d1]), p.breakout?.date].filter(Boolean);
        if (ds.some((d) => d > g0.dataAsOf)) res.a1.push({ sym, t: g0.dataAsOf, key: p.key, why: "ngày > dataAsOf" });
        if (p.kind === "confirmed" && p.lines.some((l) => l.d1 > p.confirmDate)) res.a1.push({ sym, t: g0.dataAsOf, key: p.key, why: "đường > ngày xác nhận" });
        if (!p.lines.length || p.startDate > p.endDate) res.a4.push({ sym, key: p.key });
        if (p.kind !== "confirmed") continue;
        const q = g1.patterns.find((x) => x.key === p.key && x.kind === "confirmed");
        if (!q) continue;
        res.a2Compared++;
        const strip = ({ outcome, ...x }) => JSON.stringify(x);
        if (strip(p) !== strip(q)) res.a2.push({ sym, key: p.key, a: strip(p).slice(0, 300), b: strip(q).slice(0, 300) });
      }
    }
  }
  fs.writeFileSync(path.join(outDir, "check.json"), JSON.stringify(res, null, 1));
  console.error(`check: ${res.samples} mẫu, A1 lỗi ${res.a1.length}, A2 so ${res.a2Compared} / lỗi ${res.a2.length}, A4 lỗi ${res.a4.length}`);
} else {
  const [shard, nShards, outDir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
  const trades = [], stats = { candidates: 0, badOrder: [], noLevel: 0 }; const t0 = Date.now();
  tickers.forEach((sym, si) => {
    if (si % nShards !== shard) return;
    const bars = load(sym); if (bars.length < 260) return;
    const elig = V.eligibility(bars), S = preparePattern(bars), last = S.n - 1, seen = new Set();
    const eligIdx = []; for (let i = 60; i <= last - H; i++) if (elig[i] && S.date[i] >= "2014-01-01") eligIdx.push(i);
    for (let t = 60; t <= last - 1; t += STEP) {
      if (!elig[t] || S.date[t] < "2014-01-01") continue;
      for (const p of scanPatterns(S, t)) {
        if (p.state !== "FORMING" || !Number.isFinite(p.distancePct) || Math.abs(p.distancePct) > INSIGHT.formingNearPct) continue;
        const key = keyOf(p); if (seen.has(key)) continue; seen.add(key);
        stats.candidates++;
        const s = shapeOf(p), trig = s.levelNow, tgt = s.targets[0], inv = s.invalidation, up = p.dir === "bull";
        if (![trig, tgt, inv].every(Number.isFinite)) { stats.noLevel++; continue; }
        // dùng đúng hàm của Gateway: sai chiều -> Gateway không dựng kịch bản
        if (!scenarioOf(s)) { stats.badOrder.push({ sym, date: S.date[t], type: p.type, dir: p.dir, trig, tgt, inv, close: S.C[t] }); continue; }
        // Giá hiện đã vượt phá vỡ (distancePct cùng chiều) -> người dùng thấy "đã vượt" -> ghi riêng, không mô phỏng.
        const beyond = up ? S.C[t] > trig : S.C[t] < trig;
        const r = beyond ? null : simulate(S, t, p.dir, trig, tgt, inv, last);
        const row = { sym, date: S.date[t], period: S.date[t] <= "2021-12-31" ? "dev" : "seen", type: p.type, dir: p.dir, role: p.role, beyond, ...(r ?? {}) };
        if (r?.trig) {
          const entry = S.C[r.ei], tgtPct = Math.abs(tgt / entry - 1), invPct = Math.abs(entry / inv - 1);
          const pool = eligIdx.filter((j) => (S.date[j] <= "2021-12-31") === (row.period === "dev"));
          if (pool.length && invPct > 0) row.ctrlR = control(S, pool[Math.floor(rnd() * pool.length)], p.dir, tgtPct, invPct, last);
          row.tgtPct = tgtPct; row.invPct = invPct;
        }
        trades.push(row);
      }
    }
  });
  fs.writeFileSync(path.join(outDir, `bt-${shard}.json`), JSON.stringify({ trades, stats }));
  console.error(`shard ${shard}: ${stats.candidates} ứng viên, ${trades.filter((x) => x.trig).length} kích hoạt, sai chiều ${stats.badOrder.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
