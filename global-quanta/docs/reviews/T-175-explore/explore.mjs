// THĂM DÒ chỉ đọc, chỉ DEV (kết cục ≤ 31/12/2024). Không ghi vào repo. Mỗi lần nhìn = một lần thử (ghi vào sổ thử).
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/";
const imp = (f) => import(pathToFileURL(R + f).href);
const { buildAnomPanel, anomPhase } = await imp("anomaly.js");
const { buildPanel } = await imp("riskFeatures.js");
const { walkForward, phaseSamples } = await imp("riskWalk.js");
const { PREREG } = await imp("riskDefs.js");
const { ece, auc } = await imp("riskModels.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";

// ===== A. ANOM: chọn theo xếp hạng trong ngày thay vì cờ nhị phân =====
{
  const panel = buildAnomPanel({ benchBars: bench.bars, seriesOf });
  const S = anomPhase(panel.samples, "dev");
  const base = S.reduce((a, s) => a + s.y.hit, 0) / S.length;
  console.log(`\n== A. ANOM DEV: ${S.length} mẫu, tỷ lệ nền ${pct(base)}`);
  const byDay = new Map(); for (const s of S) { if (!byDay.has(s.c)) byDay.set(s.c, []); byDay.get(s.c).push(s); }
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const row = (name, pick) => {
    let n = 0, h = 0, dd = 0; for (const c of days) { const p = pick(byDay.get(c)); if (p.length) dd++; for (const s of p) { n++; h += s.y.hit; } }
    console.log(`${name.padEnd(34)} n=${String(n).padStart(6)} ngày=${String(dd).padStart(4)} trúng=${pct(h / n).padStart(6)} lift=${(h / n / base).toFixed(2)}`);
  };
  row("cờ r1 (điểm>=4)", (a) => a.filter((s) => s.flag));
  row("mốc khối lượng (z>=4)", (a) => a.filter((s) => s.base));
  for (const k of [1, 3, 5, 10, 20]) row(`top-${k}/ngày theo điểm`, (a) => [...a].sort((x, y) => y.score - x.score || (x.ticker < y.ticker ? -1 : 1)).slice(0, k));
  for (const k of [5]) row(`top-${k}/ngày theo z khối lượng`, (a) => [...a].filter((s) => s.z.volume != null).sort((x, y) => y.z.volume - x.z.volume).slice(0, k));
  for (const [lo, hi] of [[4, 5], [5, 6], [6, 8], [8, 12], [12, 1e9]]) row(`điểm trong [${lo}, ${hi})`, (a) => a.filter((s) => s.score >= lo && s.score < hi));
  const dom = (s) => ["volume", "range", "gap", "excess"].map((k) => [k, s.z[k] == null ? -1 : k === "excess" ? Math.abs(s.z[k]) : s.z[k]]).sort((a, b) => b[1] - a[1])[0][0];
  for (const k of ["volume", "range", "gap", "excess"]) row(`cờ r1, thước đo chủ đạo = ${k}`, (a) => a.filter((s) => s.flag && dom(s) === k));
  row("điểm>=12, chủ đạo = gap", (a) => a.filter((s) => s.score >= 12 && dom(s) === "gap"));
  row("điểm>=12, chủ đạo != gap", (a) => a.filter((s) => s.score >= 12 && dom(s) !== "gap"));
  row("cờ r1 bỏ gap (max của 3 z còn lại >= 4)", (a) => a.filter((s) => Math.max(s.z.volume ?? -1, s.z.range ?? -1, Math.abs(s.z.excess ?? 0)) >= 4));
  console.log("số mẫu/ngày có cờ r1: trung bình", (S.filter((s) => s.flag).length / days.length).toFixed(1));
}

// ===== B. RISK-D: sửa lệch tỷ lệ nền bằng tỷ lệ thực tế đã biết (không dùng nhãn tương lai) =====
{
  const panel = buildPanel({ benchBars: bench.bars, seriesOf });
  const W = walkForward(panel, { lastDate: PREREG.phases.dev.lastOutcome });
  const dev = phaseSamples(panel, W.fc, "dev").filter((s) => W.fc.get(s)["D-LOGIT-1"]?.p != null);
  const cand = "D-LOGIT-1";
  const lg = (p) => Math.log(Math.min(1 - 1e-6, Math.max(1e-6, p)) / (1 - Math.min(1 - 1e-6, Math.max(1e-6, p))));
  const sg = (z) => 1 / (1 + Math.exp(-z));
  // nhãn của mẫu s chỉ biết sau s.y.endC; tại ngày c chỉ dùng mẫu có endC < c
  const all = panel.samples.filter((s) => s.y && W.fc.has(s) && W.fc.get(s)[cand]?.p != null).sort((a, b) => a.y.endC - b.y.endC);
  const WIN = 250;
  const pr = (name, p, y) => { const base = y.reduce((a, b) => a + b, 0) / y.length; const br = p.reduce((a, v, i) => a + (v - y[i]) ** 2, 0) / y.length; const b0 = y.reduce((a, v) => a + (base - v) ** 2, 0) / y.length; console.log(`${name.padEnd(30)} ECE=${ece(p, y, 10).toFixed(3)} Brier=${br.toFixed(5)} AUC=${auc(p, y).toFixed(3)} n=${y.length}`); };
  const y = dev.map((s) => s.y.d);
  console.log(`\n== B. RISK-D DEV: ${dev.length} mẫu, tỷ lệ thật ${pct(y.reduce((a, b) => a + b, 0) / y.length)}`);
  pr("r1 (D-LOGIT-1)", dev.map((s) => W.fc.get(s)[cand].p), y);
  pr("D-BASE (nền)", dev.map((s) => W.fc.get(s)["D-BASE"].p), y);
  // sửa lệch: δ = logit(tỷ lệ thật đã biết) − logit(trung bình dự báo của đúng các mẫu đó), cửa sổ 250 ngày lịch đã chấm
  let j = 0; const buf = []; const adj = []; let order = dev.map((s, i) => [s, i]).sort((a, b) => a[0].c - b[0].c);
  const out = new Array(dev.length);
  for (const [s, i] of order) {
    while (j < all.length && all[j].y.endC < s.c) { buf.push(all[j]); j++; }
    const rec = buf.filter((u) => u.y.endC >= s.c - WIN);
    let p = W.fc.get(s)[cand].p;
    if (rec.length >= 2000) { const pi = rec.reduce((a, u) => a + u.y.d, 0) / rec.length, pm = rec.reduce((a, u) => a + W.fc.get(u)[cand].p, 0) / rec.length; p = sg(lg(p) + lg(Math.max(1e-4, pi)) - lg(Math.max(1e-4, pm))); }
    out[i] = p;
  }
  pr("r1 + sửa lệch nền (cửa sổ 250)", out, y);
  const bins = (p) => { const acc = Array.from({ length: 10 }, () => [0, 0, 0]); p.forEach((v, i) => { const b = Math.min(9, Math.floor(v * 10)); acc[b][0] += v; acc[b][1] += y[i]; acc[b][2]++; }); return acc.map(([sp, sy, n], k) => n ? `[${k / 10}-${(k + 1) / 10}) n=${n} dựbáo=${(sp / n).toFixed(3)} thật=${(sy / n).toFixed(3)}` : null).filter(Boolean); };
  console.log("ECE đầy đủ r1:", ece(dev.map((s) => W.fc.get(s)[cand].p), y, 10), " sau sửa:", ece(out, y, 10));
  console.log("bin r1:\n" + bins(dev.map((s) => W.fc.get(s)[cand].p)).join("\n")); console.log("bin sau sửa:\n" + bins(out).join("\n"));
  console.log("p trung bình r1:", (dev.reduce((a, s) => a + W.fc.get(s)[cand].p, 0) / dev.length).toFixed(3), "sau sửa:", (out.reduce((a, b) => a + b, 0) / out.length).toFixed(3), "thật:", (y.reduce((a, b) => a + b, 0) / y.length).toFixed(3));
  // theo năm
  for (const yr of ["2022", "2023", "2024"]) { const idx = dev.map((s, i) => [s, i]).filter(([s]) => s.date.startsWith(yr)).map(([, i]) => i); if (!idx.length) continue; const yy = idx.map((i) => y[i]); console.log(yr, "n=" + idx.length, "thật", (yy.reduce((a, b) => a + b, 0) / yy.length).toFixed(3), "r1 p̄", (idx.reduce((a, i) => a + W.fc.get(dev[i])[cand].p, 0) / idx.length).toFixed(3), "sau sửa p̄", (idx.reduce((a, i) => a + out[i], 0) / idx.length).toFixed(3), "ECE r1", ece(idx.map((i) => W.fc.get(dev[i])[cand].p), yy, 10).toFixed(3), "ECE sửa", ece(idx.map((i) => out[i]), yy, 10).toFixed(3)); }
}
