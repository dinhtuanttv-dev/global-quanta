// THĂM DÒ 5 (chỉ DEV): quy tắc xếp hạng đơn giản cho sụt mạnh, xếp trong từng ngày (không nhìn tương lai), theo năm, so với D-LOGIT-1.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildPanel } = await imp("riskFeatures.js"); const { walkForward, phaseSamples } = await imp("riskWalk.js"); const { PREREG } = await imp("riskDefs.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const panel = buildPanel({ benchBars: bench.bars, seriesOf }); const W = walkForward(panel, { lastDate: PREREG.phases.dev.lastOutcome }); const cand = "D-LOGIT-1";
const dev = phaseSamples(panel, W.fc, "dev").filter((s) => W.fc.get(s)[cand]?.p != null);
console.log("trường mẫu:", Object.keys(dev[0]).join(","));
const by = new Map(); for (const s of dev) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
const pick = (key, frac) => { const out = []; for (const a of by.values()) { const k = Math.max(1, Math.round(a.length * frac)); out.push(...[...a].sort((x, y) => key(y) - key(x) || (x.ticker < y.ticker ? -1 : 1)).slice(0, k)); } return out; };
const rate = (a) => a.reduce((x, s) => x + s.y.d, 0) / a.length; const baseAll = rate(dev);
console.log(`nền DEV (mẫu chấm D-LOGIT): ${pct(baseAll)} n=${dev.length}`);
const keys = { "RV22 (biến động 22 phiên)": (s) => s.rv22, "lnPK22 (Parkinson 22)": (s) => s.x[FEAT_PK22], "D-LOGIT-1 p (r1)": (s) => W.fc.get(s)[cand].p };
import { FEATURES } from "file:///C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/riskDefs.js";
var FEAT_PK22 = FEATURES.indexOf("lnPK22");
for (const frac of [0.05, 0.1, 0.2]) for (const [n, k] of Object.entries(keys)) { const a = pick(k, frac); const yrs = ["2022", "2023", "2024"].map((yr) => { const b = a.filter((s) => s.date.startsWith(yr)); const all = dev.filter((s) => s.date.startsWith(yr)); return b.length ? `${yr}:${pct(rate(b))}(nền ${pct(rate(all))})` : ""; }).join(" "); console.log(`top ${pct(frac).padStart(5)} ${n.padEnd(26)} n=${String(a.length).padStart(6)} trúng=${pct(rate(a)).padStart(6)} lift=${(rate(a) / baseAll).toFixed(2)}  ${yrs}`); }
