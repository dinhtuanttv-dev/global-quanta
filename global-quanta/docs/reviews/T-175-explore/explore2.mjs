// THĂM DÒ 2 (chỉ DEV): hiệu chuẩn lại D bằng chính các dự báo ngoài mẫu đã biết nhãn (Platt trượt), giống cách conformal của V.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/";
const imp = (f) => import(pathToFileURL(R + f).href);
const { buildPanel } = await imp("riskFeatures.js"); const { walkForward, phaseSamples } = await imp("riskWalk.js");
const { PREREG } = await imp("riskDefs.js"); const { ece, auc } = await imp("riskModels.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const panel = buildPanel({ benchBars: bench.bars, seriesOf });
const W = walkForward(panel, { lastDate: PREREG.phases.dev.lastOutcome });
const cand = "D-LOGIT-1";
const lg = (p) => { const q = Math.min(1 - 1e-6, Math.max(1e-6, p)); return Math.log(q / (1 - q)); }; const sg = (z) => 1 / (1 + Math.exp(-z));
const all = panel.samples.filter((s) => s.y && W.fc.has(s) && W.fc.get(s)[cand]?.p != null).sort((a, b) => a.y.endC - b.y.endC);
const dev = phaseSamples(panel, W.fc, "dev").filter((s) => W.fc.get(s)[cand]?.p != null);
const y = dev.map((s) => s.y.d), P0 = dev.map((s) => W.fc.get(s)[cand].p);
function platt(zs, ys) { // 2 tham số, Newton, L2 nhẹ về (a=0,b=1)
  let a = 0, b = 1; for (let it = 0; it < 30; it++) { let ga = 0, gb = 0, haa = 1e-3, hab = 0, hbb = 1e-3; for (let i = 0; i < zs.length; i++) { const p = sg(a + b * zs[i]), r = p - ys[i], w = p * (1 - p); ga += r; gb += r * zs[i]; haa += w; hab += w * zs[i]; hbb += w * zs[i] * zs[i]; }
    ga += 1e-3 * a; gb += 1e-3 * (b - 1); const det = haa * hbb - hab * hab; if (!(det > 0)) break; const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det; a -= da; b -= db; if (Math.abs(da) + Math.abs(db) < 1e-7) break; } return [a, b]; }
const stat = (name, p, yy) => { const br = p.reduce((a, v, i) => a + (v - yy[i]) ** 2, 0) / yy.length; console.log(`${name.padEnd(38)} n=${String(yy.length).padStart(6)} ECE=${ece(p, yy, 10).toFixed(3)} Brier=${br.toFixed(5)} AUC=${auc(p, yy).toFixed(3)}`); };
for (const WIN of [250, 500]) {
  const out = new Array(dev.length).fill(null); const order = dev.map((s, i) => [s, i]).sort((a, b) => a[0].c - b[0].c);
  const grid = [...new Set(order.map(([s]) => s.c))]; let cur = null, curC = -1e9, j = 0; const buf = [];
  for (const [s, i] of order) {
    if (s.c - curC >= 20) { curC = s.c; while (j < all.length && all[j].y.endC < s.c) { buf.push(all[j]); j++; } const rec = buf.filter((u) => u.y.endC >= s.c - WIN); cur = rec.length >= 3000 ? platt(rec.map((u) => lg(W.fc.get(u)[cand].p)), rec.map((u) => u.y.d)) : null; }
    out[i] = cur ? sg(cur[0] + cur[1] * lg(P0[i])) : null;
  }
  const idx = out.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
  console.log(`\n== cửa sổ ${WIN} ngày: có hiệu chuẩn lại cho ${idx.length}/${dev.length} mẫu`);
  stat("r1 (cùng mẫu)", idx.map((i) => P0[i]), idx.map((i) => y[i])); stat("r1 + Platt trượt", idx.map((i) => out[i]), idx.map((i) => y[i]));
  stat("D-BASE (cùng mẫu)", idx.map((i) => W.fc.get(dev[i])["D-BASE"].p), idx.map((i) => y[i]));
  for (const yr of ["2023", "2024"]) { const ii = idx.filter((i) => dev[i].date.startsWith(yr)); if (ii.length) { stat(`  ${yr} r1`, ii.map((i) => P0[i]), ii.map((i) => y[i])); stat(`  ${yr} r1 + Platt`, ii.map((i) => out[i]), ii.map((i) => y[i])); } }
}
