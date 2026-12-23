// T-182 — đo ảnh hưởng của việc Gateway làm tròn xác suất r1 (publicRow: 0,1 điểm phần trăm) khi chọn đối chứng E1 của RISK-r2.
// CHỈ MÔ TẢ: không đổi luật, không chọn quy tắc. Chỉ DEV (kết cục ≤ 31/12/2024), dữ liệu cắt tại mốc đó. 0 đồng, không ghi DB.
//   node scripts/quant-e1-rounding.mjs <dataDir> <outJson>
import fs from "node:fs";
import path from "node:path";
import { PREREG as R1 } from "../src/market/quant/riskDefs.js";
import { buildPanel } from "../src/market/quant/riskFeatures.js";
import { walkForward } from "../src/market/quant/riskWalk.js";
import { alertCount, dayRecords, evaluateRisk2, pickTop, relabel } from "../src/market/quant/risk2.js";
import { RISK2_PREREG } from "../src/market/quant/risk2Defs.js";

const [dataDir, outJson] = process.argv.slice(2);
if (!dataDir || !outJson) { console.error("Cách dùng: node scripts/quant-e1-rounding.mjs <dataDir> <outJson>"); process.exit(1); }
const last = R1.phases.dev.lastOutcome, from = R1.phases.dev.from, cand = "D-LOGIT-1";
const load = (t) => { const f = path.join(dataDir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const cut = (b) => b.filter((x) => x.date <= last), bench = load("VNINDEX"); bench.bars = cut(bench.bars);
const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dataDir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, cut(s.bars)); }
const panel = buildPanel({ benchBars: bench.bars, seriesOf }), labels = relabel(panel, seriesOf);
const W = walkForward(panel, { lastDate: last });
const S = panel.samples.filter((s) => s.date >= from && s.date <= last), lab = (s) => labels.get(`${s.ticker}|${s.date}`) ?? null;
const pExact = (s) => W.fc.get(s)?.[cand]?.p ?? null;
const roundGw = (p) => (p == null ? null : Math.round(p * 1000) / 1000); // publicRow: round(p·100, 1) rồi Gateway chia 100
const pRound = (s) => roundGw(pExact(s));

// 1) Cùng quy trình chấm cổng, chỉ khác E1 chọn bằng p chính xác hay p đã làm tròn
const evExact = evaluateRisk2(dayRecords(S, lab, pExact)), evRound = evaluateRisk2(dayRecords(S, lab, pRound));

// 2) Mức khác biệt của TẬP E1 từng ngày, và số ca hoà ở biên top-k do làm tròn
const by = new Map(); for (const s of S) { if (pExact(s) == null) continue; if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
let days = 0, differ = 0, jac = 0, boundaryTie = 0, boundaryTieExact = 0, swapped = 0, kSum = 0;
// Ca hoà cắt ngang biên top-k: có mã trong và mã ngoài nhóm top-k cùng giá trị ở biên (phá hoà theo mã tăng dần).
const straddles = (ss, k, pf) => { const sorted = [...ss].sort((x, y) => pf(y) - pf(x)), edge = pf(sorted[Math.min(k, sorted.length) - 1]); return sorted.slice(0, k).some((s) => pf(s) === edge) && sorted.slice(k).some((s) => pf(s) === edge); };
for (const ss of by.values()) {
  const k = alertCount(ss.length), a = pickTop(ss, pExact, k).map((s) => s.ticker), b = pickTop(ss, pRound, k).map((s) => s.ticker), A = new Set(a), B = new Set(b);
  const inter = a.filter((t) => B.has(t)).length; days++; kSum += k; jac += inter / (a.length + b.length - inter);
  if (inter < a.length) { differ++; swapped += a.length - inter; }
  if (straddles(ss, k, pRound)) boundaryTie++;
  if (straddles(ss, k, pExact)) boundaryTieExact++;
}
const q = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4);
const report = {
  prereg: RISK2_PREREG.id, phase: "dev (chỉ mô tả)", note: "Không đổi luật. DEV đã bị nhìn nhiều lần: không phải bằng chứng.", window: { from, to: last }, rounding: "p → round(p·1000)/1000 (0,1 điểm phần trăm, như publicRow của r1)",
  daysWithE1: days, avgK: q(kSum / days), daysE1SetDiffers: differ, shareDaysDiffer: q(differ / days), avgJaccard: q(jac / days), tickersSwappedTotal: swapped, daysTieStraddlesTopKBoundary: { exactP: boundaryTieExact, roundedP: boundaryTie },
  exact: { matchedDays: evExact.matchedDays, rateR2: q(evExact.rate.r2), rateE1: q(evExact.rate.r1), diffE1Ci: evExact.ci?.diffE1?.map(q), Q3: evExact.gates.Q3, Q4: evExact.gates.Q4, statement: { err1: q(evExact.statement.err1), err2: q(evExact.statement.err2), ratio: q(evExact.statement.ratio) } },
  rounded: { matchedDays: evRound.matchedDays, rateR2: q(evRound.rate.r2), rateE1: q(evRound.rate.r1), diffE1Ci: evRound.ci?.diffE1?.map(q), Q3: evRound.gates.Q3, Q4: evRound.gates.Q4, statement: { err1: q(evRound.statement.err1), err2: q(evRound.statement.err2), ratio: q(evRound.statement.ratio) } },
};
fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify(report, null, 1));
console.error(JSON.stringify(report, null, 1));
