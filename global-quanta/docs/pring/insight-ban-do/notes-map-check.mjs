// T-066 GĐ2: kiểm MapItemV1 của CAN SLIM / IHS / Base trên kết quả quét THẬT hiện hành của Gateway production (/api/market/strategies/:id, chỉ đọc).
// Chạy bộ chuyển cục bộ trên MỌI mã có kết quả, rồi validatePIT. Dùng: node notes-map-check.mjs <thư mục ra> [Gateway URL]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { buildPatternNotes } = await import(pathToFileURL(path.join(B, "patternNotes.js")).href);
const { toNoteMapItems, validatePIT } = await import(pathToFileURL(path.join(B, "pring/mapItem.js")).href);
const G = process.argv[3] || "https://gateway-production-1da0.up.railway.app", H = { origin: "https://dinhtuan-ck.vercel.app" };
const docs = {};
for (const id of ["camslim", "base-breakout", "ihs", "sepa"]) {
  const r = await fetch(`${G}/api/market/strategies/${id}`, { headers: H });
  docs[id] = r.ok ? await r.json() : null;
  console.error(id, r.status, Array.isArray(docs[id]?.results) ? docs[id].results.length + " kết quả" : "không có", docs[id]?.dataAsOf ?? docs[id]?.date ?? "");
}
const tickers = new Set(); for (const d of Object.values(docs)) for (const r of d?.results ?? []) tickers.add(r.ticker);
const res = { tickers: tickers.size, items: 0, bySource: {}, byStatus: {}, violations: [], stale: 0 };
for (const sym of tickers) {
  const n = buildPatternNotes(sym, { docs: Object.fromEntries(Object.entries(docs).filter(([, d]) => d)) });
  for (const it of toNoteMapItems(n.models, { asOf: n.dataAsOf })) {
    res.items++; res.bySource[it.source] = (res.bySource[it.source] ?? 0) + 1; res.byStatus[it.status] = (res.byStatus[it.status] ?? 0) + 1; (res.byEvidence ??= {})[it.evidence.level] = (res.byEvidence[it.evidence.level] ?? 0) + 1; if (it.series.stale) res.stale++;
    const v = validatePIT(it, it.series.asOf); if (v.length) res.violations.push({ sym, id: it.id, v });
  }
}
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(path.join(process.argv[2], "notes-map-check.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, violations: res.violations.length, sample: res.violations.slice(0, 3) }, null, 1));
