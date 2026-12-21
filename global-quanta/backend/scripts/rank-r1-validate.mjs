// RANK-r1 — kiểm định xếp hạng mã (docs/quant-models/21_PREREG_RANK-r1.md). Chạy trên PC, 0 đồng, dùng chung dữ liệu đã tải của RISK-r1:
//   node scripts/risk-r1-validate.mjs fetch <dataDir>          (tải một lần, dùng chung; cần taxonomy.json cho trần ngành)
//   node scripts/rank-r1-validate.mjs dev <dataDir> <outDir>    DEV: chọn λ theo IC, mô tả (được chạy)
//   node scripts/rank-r1-validate.mjs oos <dataDir> <outDir>    OOS MỘT LẦN (phụ) — KHOÁ: cần RANK_R1_OOS_APPROVED=1
// Pha dev ghi thêm rank-r1-model.json: hệ số đóng băng (λ chọn trên DEV, huấn luyện trên mọi mẫu đủ nhãn) cho sổ tiến trên Gateway.
// Lưới cân bằng như radar-a-validate: ce0 = phiên lịch đầu tiên (từ 252) có ≥ 100 mã, rồi mỗi 20 phiên. DEV và OOS dùng chung lưới.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareAlpha } from "../src/market/alpha/factors.js";
import { createCache, evaluateRank, exportModel, firstDecision, selectLambda, simulateRank, srVarianceOf } from "../src/market/quant/rank.js";
import { RANK, RANK_ENGINE, RANK_PORTFOLIO, RANK_PREREG, RANK_PREREG_HASH } from "../src/market/quant/rankDefs.js";

const argv = process.argv.slice(2);
const [phase, dataDir, outDir] = argv;
if (!["dev", "oos"].includes(phase) || !dataDir || !outDir) { console.error("Cách dùng: node scripts/rank-r1-validate.mjs <dev|oos> <dataDir> <outDir>"); process.exit(1); }
let root = path.dirname(fileURLToPath(import.meta.url));
for (let i = 0; i < 8 && !fs.existsSync(path.join(root, ".git")); i++) root = path.dirname(root);
const rel = path.relative(root, path.resolve(dataDir));
if (fs.existsSync(path.join(root, ".git")) && !rel.startsWith("..") && !path.isAbsolute(rel) && !argv.includes("--allow-in-repo")) { console.error("dataDir nằm trong repo. Repo công khai: để dữ liệu giá ngoài repo."); process.exit(3); }
const oosPath = path.join(outDir, "rank-r1-oos-report.json");
if (phase === "oos") {
  if (process.env[RANK_PREREG.phases.oos.approvalEnv] !== "1") { console.error(`OOS RANK-r1 bị KHOÁ: cần chủ dự án duyệt (${RANK_PREREG.phases.oos.approvalEnv}=1).`); process.exit(5); }
  if (fs.existsSync(oosPath)) { console.error("OOS RANK-r1 đã chạy một lần — không chạy lại."); process.exit(2); }
}
const t0 = Date.now();
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
const load = (t) => { const f = path.join(dataDir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX");
if (!bench?.bars?.length) { console.error("Thiếu bars/VNINDEX.json — chạy risk-r1-validate.mjs fetch trước."); process.exit(4); }
const tax = fs.existsSync(path.join(dataDir, "taxonomy.json")) ? read("taxonomy.json") : {};
const seriesOf = new Map();
for (const { ticker } of read("universe.json")) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const sectorOf = new Map(Object.entries(tax.symbols ?? {}).map(([t, v]) => [t, v?.l2 ?? null]));
const data = prepareAlpha({ seriesOf, benchBars: bench.bars, sectorOf });
const D = data.cal.dates, last = D.length - 1;
const ce0 = firstDecision(data);
const grid = []; for (let c = ce0; c + 1 + RANK.horizon <= last; c += RANK_PORTFOLIO.rebalance) grid.push(c);
const outcomeDate = (c) => D[c + 1 + RANK.horizon];
const devCes = grid.filter((c) => outcomeDate(c) <= RANK_PREREG.phases.dev.lastOutcome);
console.error(`${data.items.length} mã · lịch ${D[0]} → ${D[last]} · lưới từ ${D[ce0]} (${grid.length} kỳ) · DEV ${devCes.length} kỳ`);
const cache = createCache(data);
// lượt 1: chọn λ trên DEV (placebo theo λ giữa); lượt 2: chạy lại với λ đã chọn (placebo theo turnover của λ chọn)
const pass1 = simulateRank(data, devCes, { c0: ce0, cache });
const chosen = selectLambda(pass1.windows);
const sim = simulateRank(data, phase === "dev" ? devCes : grid, { c0: ce0, cache, select: chosen.lambda });
const windows = phase === "dev" ? sim.windows : sim.windows.filter((w) => w.date >= RANK_PREREG.phases.oos.from);
const ev = evaluateRank(windows, { phase, lambda: chosen.lambda });
const report = {
  prereg: RANK_PREREG.id, engine: RANK_ENGINE, hash: RANK_PREREG_HASH, phase, ranAt: new Date().toISOString(),
  data: { tickers: data.items.length, from: D[0], to: D[last], gridFrom: D[ce0], sectors: sectorOf.size ? "taxonomy.json" : "không có (trần ngành gộp chung)" },
  selected: chosen, windows: windows.length, firstDecision: windows[0]?.date ?? null, lastDecision: windows.at(-1)?.date ?? null,
  ...ev,
  series: windows.map((w) => ({ date: w.date, n: w.n, uni: w.uni, R: w.R[chosen.lambda].net, mom: w.mom.net, placebo: w.placebo, to: w.R[chosen.lambda].to, ic: w.R[chosen.lambda].ic })),
  note: phase === "dev" ? "DEV: chỉ mô tả, không chỉnh luật theo kết quả." : "OOS một lần RANK-r1 (phụ: 2025–2026 đã được A-r1 nhìn; sổ tiến là phán quyết chính).",
  survivorship: "Universe chỉ gồm mã đang niêm yết lúc tải: thiên lệch sống sót ảnh hưởng mạnh tới xếp hạng (mã sụt rồi huỷ niêm yết không có trong mẫu).",
  ms: Date.now() - t0,
};
fs.mkdirSync(outDir, { recursive: true });
const out = phase === "dev" ? path.join(outDir, "rank-r1-dev-report.json") : oosPath;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
if (phase === "dev") {
  const model = exportModel(data, { lambda: chosen.lambda, c0: ce0, srVariance: srVarianceOf(sim.windows), cache });
  if (model) fs.writeFileSync(path.join(outDir, "rank-r1-model.json"), JSON.stringify({ prereg: RANK_PREREG.id, hash: RANK_PREREG_HASH, ...model }, null, 1));
  console.error(model ? `hệ số đóng băng -> ${path.join(outDir, "rank-r1-model.json")} (λ ${model.lambda}, ${model.samples} mẫu tới ${model.trainedTo})` : "chưa đủ mẫu để xuất hệ số");
}
const g = ev.gates;
console.error(`${phase.toUpperCase()} ${windows.length} kỳ · λ ${chosen.lambda} (IC ${chosen.ic}) · R−uni ${g.G2.mean} [${g.G2.lo}, ${g.G2.hi}] · R−placebo ${g.G3.mean} [${g.G3.lo}, ${g.G3.hi}] · R ${g.G4.meanR} vs mom ${g.G4.meanMom} · DSR ${g.G5.prob ?? "—"} · turnover ${g.G6.meanTurnover} · ${ev.verdict}`);
console.error(`-> ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
