// ANOM-r1 — kiểm định phát hiện bất thường (docs/quant-models/11_PREREG_ANOM-r1.md). Chạy trên PC, 0 đồng, dùng chung dữ liệu đã tải của RISK-r1:
//   node scripts/risk-r1-validate.mjs fetch <dataDir>        (tải một lần, dùng chung)
//   node scripts/anom-r1-validate.mjs dev <dataDir> <outDir>  DEV: mô tả (được chạy)
//   node scripts/anom-r1-validate.mjs oos <dataDir> <outDir>  OOS MỘT LẦN — KHOÁ: cần ANOM_R1_OOS_APPROVED=1 (chủ dự án duyệt)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { anomPhase, buildAnomPanel, evaluateAnom } from "../src/market/quant/anomaly.js";
import { ANOM_ENGINE, ANOM_PREREG, ANOM_PREREG_HASH } from "../src/market/quant/anomDefs.js";
import { jointAuthorized } from "../src/market/quant/oosLock.js";

const argv = process.argv.slice(2);
const [phase, dataDir, outDir] = argv;
if (!["dev", "oos"].includes(phase) || !dataDir || !outDir) { console.error("Cách dùng: node scripts/anom-r1-validate.mjs <dev|oos> <dataDir> <outDir>"); process.exit(1); }
let root = path.dirname(fileURLToPath(import.meta.url));
for (let i = 0; i < 8 && !fs.existsSync(path.join(root, ".git")); i++) root = path.dirname(root);
const rel = path.relative(root, path.resolve(dataDir));
if (fs.existsSync(path.join(root, ".git")) && !rel.startsWith("..") && !path.isAbsolute(rel) && !argv.includes("--allow-in-repo")) {
  console.error(`dataDir ${path.resolve(dataDir)} nằm trong repo. Repo công khai: để dữ liệu giá ngoài repo.`); process.exit(3);
}
const oosPath = path.join(outDir, "anom-r1-oos-report.json");
const preflight = argv.includes("--preflight"); // kiểm dữ liệu cho lệnh gộp: không chấm, không cần duyệt
if (phase === "oos" && !preflight) {
  // T-180: OOS ANOM-r1 chỉ chạy CÙNG ANOM-r2 qua scripts/quant-oos-joint.mjs (một lần nhìn OOS cho cả hai).
  const j = jointAuthorized({ model: "anom", dataDir, env: process.env });
  if (!j.ok) { console.error(j.message); process.exit(j.code); }
  if (process.env[ANOM_PREREG.phases.oos.approvalEnv] !== "1") { console.error(`OOS ANOM-r1 bị KHOÁ: cần chủ dự án duyệt (${ANOM_PREREG.phases.oos.approvalEnv}=1).`); process.exit(5); }
  if (fs.existsSync(oosPath)) { console.error("OOS ANOM-r1 đã chạy một lần — không chạy lại."); process.exit(2); }
}
const t0 = Date.now();
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
const load = (t) => { const f = path.join(dataDir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX");
if (!bench?.bars?.length) { console.error("Thiếu bars/VNINDEX.json — chạy risk-r1-validate.mjs fetch trước."); process.exit(4); }
const seriesOf = new Map();
for (const { ticker } of read("universe.json")) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const noOpen = [...seriesOf.values()].every((bars) => bars.every((b) => b.open == null));
const panel = buildAnomPanel({ benchBars: bench.bars, seriesOf });
const scored = anomPhase(panel.samples, phase);
if (preflight) {
  const win = ANOM_PREREG.phases.oos;
  if (seriesOf.size < 0.9 * read("universe.json").length) { console.error(`Dữ liệu thiếu: ${seriesOf.size} mã đủ điều kiện (cần ≥ 90 % universe).`); process.exit(7); }
  if (panel.calendar.at(-1) < win.lastForecast) { console.error(`Dữ liệu thiếu: VN-Index tới ${panel.calendar.at(-1)}, cần tới ${win.lastForecast}.`); process.exit(7); }
  if (!scored.length) { console.error("Không có mẫu có kết cục trong giai đoạn OOS."); process.exit(8); }
  console.error(`ANOM-r1 preflight đạt: ${seriesOf.size} mã, ${scored.length} mẫu có kết cục trong OOS.`); process.exit(0);
}
const ev = evaluateAnom(scored);
const c = ev.candidate;
const report = {
  prereg: ANOM_PREREG.id, engine: ANOM_ENGINE, hash: ANOM_PREREG_HASH, phase, ranAt: new Date().toISOString(),
  data: { tickers: seriesOf.size, from: panel.calendar[0], to: panel.calendar.at(-1), gapMeasure: noOpen ? "thiếu giá mở cửa (tải lại bằng risk-r1-validate.mjs fetch bản mới)" : "có" },
  window: { from: scored[0]?.date ?? null, to: scored.at(-1)?.date ?? null, samples: scored.length },
  ...ev,
  verdict: phase === "dev" ? "DEV — chỉ mô tả, không phải phán quyết" : `OOS: ${ev.gates.A1 ? "ĐẠT" : "KHÔNG ĐẠT"} (A1)`,
  survivorship: "Universe chỉ gồm mã đang niêm yết lúc tải: còn thiên lệch sống sót.",
  ms: Date.now() - t0,
};
fs.mkdirSync(outDir, { recursive: true });
const out = phase === "dev" ? path.join(outDir, "anom-r1-dev-report.json") : oosPath;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.error(`${phase.toUpperCase()} ${scored.length} mẫu · cờ ${c.flags} (${ev.clusters} cụm) · tỷ lệ ${c.rate} vs ${c.otherRate} · tỷ số ${c.ratio} [${c.ratioCi}] · mốc khối lượng ${ev.baseline.ratio} · ${report.verdict}`);
console.error(`-> ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
