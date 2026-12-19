// T-066 PR2: kiểm ngược MapItemV1 trên dữ liệu thật. Dữ liệu snapshot 2026-12-15 cắt 2024-12-31 (không dùng 2025+). Mô tả, chưa kiểm định.
//   M-A  mọi mục (D và W) qua validatePIT: 0 vi phạm
//   M-B  0 mô hình hai chiều chưa phá vỡ mang vai trò "continuation"; đếm bao nhiêu mục là "unclear"
//   M-C  băm đầu ra scanPatterns (bỏ trường `bidirectional`) — chạy trên mã mới và mã main, phải TRÙNG: thêm trường không đổi gì khác
// Dùng: node pr2-check.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { pringInsightDetail } = await import(pathToFileURL(path.join(B, "pring/insightTask.js")).href);
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
let mapItem = null; try { if (process.env.HASH_ONLY) throw 0; mapItem = await import(pathToFileURL(path.join(B, "pring/mapItem.js")).href); } catch { /* mã main: chưa có */ }
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers.slice(0, Number(process.env.N ?? 60));
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const res = { samples: 0, items: 0, byTf: { D: 0, W: 0 }, violations: [], unclear: 0, bidirForming: 0, bidirContinuation: 0, byStatus: {}, byEvidence: {}, scanHash: null };
const h = crypto.createHash("sha256");
for (const sym of tickers) {
  const bars = load(sym); if (bars.length < 800) continue;
  for (const end of [bars.length, bars.length - 250, bars.length - 500]) {
    const cut = bars.slice(0, end).slice(-750);
    // M-C: băm đầu ra scanPatterns trên 5 phiên cuối của mỗi mẫu
    const S = preparePattern(cut);
    for (let t = S.n - 5; t < S.n; t++) h.update(JSON.stringify(scanPatterns(S, t, { includeStale: true, maxOut: 50 }), (k, v) => (k === "bidirectional" ? undefined : v)));
    if (!mapItem) continue;
    const doc = pringInsightDetail(sym, { bars: cut }, { v2: true }); if (!doc?.geometry) continue;
    res.samples++;
    for (const tf of ["D", "W"]) {
      const g = tf === "D" ? doc.geometry : doc.weekly?.geometry; if (!g) continue;
      for (const it of mapItem.toMapItems(g, { tf })) {
        res.items++; res.byTf[tf]++; res.byStatus[it.status] = (res.byStatus[it.status] ?? 0) + 1; res.byEvidence[it.evidence.level] = (res.byEvidence[it.evidence.level] ?? 0) + 1;
        const v = mapItem.validatePIT(it, g.dataAsOf); if (v.length) res.violations.push({ sym, id: it.id, v });
        if (it.direction === "unclear") res.unclear++;
        const src = g.patterns.find((p) => `pring|${tf}|${p.key}` === it.id);
        if (src?.kind === "forming" && src.bidirectional) { res.bidirForming++; if (it.role === "continuation") res.bidirContinuation++; }
      }
    }
  }
}
res.scanHash = h.digest("hex");
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(path.join(process.argv[2], `pr2-check-${mapItem ? "new" : "main"}.json`), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, violations: res.violations.length, sampleViolations: res.violations.slice(0, 3) }, null, 1));
