// THĂM DÒ 3 (chỉ DEV): (A) ANOM xác nhận hai thước đo; (B) RISK-D chỉ phát khi AUC ngoài mẫu gần đây đã biết ≥ ngưỡng.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildAnomPanel, anomPhase } = await imp("anomaly.js"); const { buildPanel } = await imp("riskFeatures.js");
const { walkForward, phaseSamples } = await imp("riskWalk.js"); const { PREREG } = await imp("riskDefs.js"); const { ece, auc } = await imp("riskModels.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
{ // A
  const S = anomPhase(buildAnomPanel({ benchBars: bench.bars, seriesOf }).samples, "dev"); const base = S.reduce((a, s) => a + s.y.hit, 0) / S.length;
  const days = new Set(S.map((s) => s.c)).size;
  const z = (s) => ({ v: s.z.volume ?? -9, r: s.z.range ?? -9, g: s.z.gap ?? -9, e: Math.abs(s.z.excess ?? 0) });
  const k = (s, t, keys) => keys.filter((q) => z(s)[q] >= t).length;
  const row = (name, f) => { const a = S.filter(f); const h = a.reduce((x, s) => x + s.y.hit, 0); const dd = new Set(a.map((s) => s.c)).size; console.log(`${name.padEnd(46)} cờ=${String(a.length).padStart(6)} /ngày=${(a.length / days).toFixed(2).padStart(5)} trúng=${pct(h / a.length).padStart(6)} lift=${(h / a.length / base).toFixed(2)} sai/đúng=${((1 - h / a.length) / (h / a.length)).toFixed(2)} cụm-ngày=${dd}`); };
  console.log(`== A. ANOM DEV, nền ${pct(base)}, ${days} ngày`);
  row("r1: max>=4 (cả 4 thước đo)", (s) => s.flag);
  row("bỏ gap: max(v,r,e)>=4", (s) => Math.max(z(s).v, z(s).r, z(s).e) >= 4);
  row("v>=4 (mốc)", (s) => z(s).v >= 4);
  row("hai trong {v,r,e} cùng >=3", (s) => k(s, 3, ["v", "r", "e"]) >= 2);
  row("hai trong {v,r,e} cùng >=2.5", (s) => k(s, 2.5, ["v", "r", "e"]) >= 2);
  row("v>=3 và (r>=3 hoặc e>=3)", (s) => z(s).v >= 3 && (z(s).r >= 3 || z(s).e >= 3));
  row("v>=2 và (r>=4 hoặc e>=4)", (s) => z(s).v >= 2 && (z(s).r >= 4 || z(s).e >= 4));
  row("cả 3 {v,r,e} >=2", (s) => k(s, 2, ["v", "r", "e"]) === 3);
}
{ // B
  const panel = buildPanel({ benchBars: bench.bars, seriesOf }); const W = walkForward(panel, { lastDate: PREREG.phases.dev.lastOutcome }); const cand = "D-LOGIT-1";
  const all = panel.samples.filter((s) => s.y && W.fc.has(s) && W.fc.get(s)[cand]?.p != null).sort((a, b) => a.y.endC - b.y.endC);
  const dev = phaseSamples(panel, W.fc, "dev").filter((s) => W.fc.get(s)[cand]?.p != null).sort((a, b) => a.c - b.c);
  const brier = (a) => a.reduce((x, s) => x + (W.fc.get(s)[cand].p - s.y.d) ** 2, 0) / a.length, brierB = (a) => a.reduce((x, s) => x + (W.fc.get(s)["D-BASE"].p - s.y.d) ** 2, 0) / a.length;
  const au = (a) => auc(a.map((s) => W.fc.get(s)[cand].p), a.map((s) => s.y.d));
  for (const WIN of [250]) for (const TH of [0.52, 0.55, 0.58]) {
    let curC = -1e9, show = false, j = 0; const buf = []; const shown = [], hidden = [], trace = [];
    for (const s of dev) {
      if (s.c - curC >= 20) { curC = s.c; while (j < all.length && all[j].y.endC < s.c) { buf.push(all[j]); j++; } const rec = buf.filter((u) => u.y.endC >= s.c - WIN); const a = rec.length >= 3000 ? au(rec) : null; show = a != null && a >= TH; trace.push(`${s.date}:${a == null ? "—" : a.toFixed(2)}${show ? "✓" : "✗"}`); }
      (show ? shown : hidden).push(s);
    }
    const f = (n, a) => a.length > 2000 ? `${n}: n=${a.length} (${pct(a.length / dev.length)}) AUC=${au(a).toFixed(3)} Brier r1=${brier(a).toFixed(4)} nền=${brierB(a).toFixed(4)} BSS=${(1 - brier(a) / brierB(a)).toFixed(3)} ECE=${ece(a.map((s) => W.fc.get(s)[cand].p), a.map((s) => s.y.d), 10).toFixed(3)} tỷ lệ thật=${pct(a.reduce((x, s) => x + s.y.d, 0) / a.length)}` : `${n}: n=${a.length}`;
    console.log(`\n== B. RISK-D phát khi AUC trượt ${WIN} ngày đã biết ≥ ${TH}`); console.log(f("phát  ", shown)); console.log(f("im lặng", hidden)); if (TH === 0.55) console.log("vết:", trace.join(" ").slice(0, 900));
  }
}
