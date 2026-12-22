// ANOM-r2 / RISK-r2 — kiểm định trên PC (docs/quant-models/14_PREREG_ANOM-r2.md, 04_PREREG_RISK-r2.md). 0 đồng, không ghi DB, không dùng khoá.
//   node scripts/quant-r2-validate.mjs anom|risk dev <dataDir> <outDir>    DEV: chỉ mô tả (DEV đã bị nhìn 9 lần, KHÔNG phải bằng chứng)
//   node scripts/quant-r2-validate.mjs anom|risk oos <dataDir> <outDir>    OOS MỘT LẦN — KHOÁ (oosLock.js): duyệt đích danh + không trước 16:00 24/12/2026 + chưa có báo cáo
// dataDir = dữ liệu đã tải bằng risk-r1-validate.mjs fetch, phải nằm NGOÀI repo (repo công khai).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PREREG as R1 } from "../src/market/quant/riskDefs.js";
import { ANOM2_ENGINE, ANOM2_PREREG, ANOM2_PREREG_HASH } from "../src/market/quant/anom2Defs.js";
import { RISK2_ENGINE, RISK2_PREREG, RISK2_PREREG_HASH } from "../src/market/quant/risk2Defs.js";
import { buildAnomPanel } from "../src/market/quant/anomaly.js";
import { dayRecords as anomDays, evaluateAnom2 } from "../src/market/quant/anom2.js";
import { buildPanel } from "../src/market/quant/riskFeatures.js";
import { walkForward } from "../src/market/quant/riskWalk.js";
import { dayRecords as riskDays, evaluateRisk2, relabel } from "../src/market/quant/risk2.js";
import { claimOosLock, jointAuthorized, oosGate } from "../src/market/quant/oosLock.js";

const argv = process.argv.slice(2), [model, phase, dataDir, outDir] = argv;
if (!["anom", "risk"].includes(model) || !["dev", "oos"].includes(phase) || !dataDir || !outDir) { console.error("Cách dùng: node scripts/quant-r2-validate.mjs <anom|risk> <dev|oos> <dataDir> <outDir>"); process.exit(1); }
const P = model === "anom" ? ANOM2_PREREG : RISK2_PREREG, ENGINE = model === "anom" ? ANOM2_ENGINE : RISK2_ENGINE, HASH = model === "anom" ? ANOM2_PREREG_HASH : RISK2_PREREG_HASH;
const SURVIVOR = "Universe chỉ gồm mã đang niêm yết lúc tải: còn thiên lệch sống sót (mã bất thường / sụt mạnh rồi huỷ niêm yết không có trong mẫu).";

function repoRoot() { let d = path.dirname(fileURLToPath(import.meta.url)); for (let i = 0; i < 8; i++) { if (fs.existsSync(path.join(d, ".git"))) return d; const up = path.dirname(d); if (up === d) break; d = up; } return null; }
const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };
const root = repoRoot();
if (root && inside(path.resolve(dataDir), root) && !argv.includes("--allow-in-repo")) { console.error(`dataDir ${path.resolve(dataDir)} nằm trong repo. Để dữ liệu giá ngoài repo.`); process.exit(3); }

const oosPath = path.join(outDir, `${model}2-oos-report.json`), lockPath = path.join(dataDir, `.quant-${P.id}-oos-lock.json`);
const preflight = argv.includes("--preflight"); // kiểm dữ liệu cho lệnh gộp: không chấm, không tạo dấu, không cần duyệt
if (phase === "oos" && !preflight) {
  // T-180: OOS r2 chỉ chạy CÙNG r1 qua scripts/quant-oos-joint.mjs (một lần nhìn OOS cho cả hai).
  const j = jointAuthorized({ model, dataDir, env: process.env });
  if (!j.ok) { console.error(j.message); process.exit(j.code); }
  const g = oosGate({ prereg: P, env: process.env, now: Date.now(), reportExists: fs.existsSync(oosPath) || fs.existsSync(lockPath) });
  console.error(g.message);
  if (!g.ok) process.exit(g.code);
}

const t0 = Date.now();
const load = (t) => { const f = path.join(dataDir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX");
if (!bench?.bars?.length) { console.error("Thiếu bars/VNINDEX.json — chạy risk-r1-validate.mjs fetch trước."); process.exit(4); }
const win = phase === "dev" ? P.phases.dev : P.phases.oos, from = win.from, last = win.lastOutcome ?? win.lastForecast;
// DEV chỉ thấy dữ liệu tới hết lastOutcome (không dựng nhãn / điểm trên dữ liệu OOS); OOS thấy toàn bộ.
const cut = (bars) => (phase === "dev" ? bars.filter((b) => b.date <= last) : bars);
const universe = JSON.parse(fs.readFileSync(path.join(dataDir, "universe.json"), "utf8")), seriesOf = new Map();
for (const { ticker } of universe) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, cut(s.bars)); }
bench.bars = cut(bench.bars);
// Kiểm dữ liệu TRƯỚC khi tiêu lượt OOS: đủ độ phủ mã và lịch tới hết giai đoạn.
if (seriesOf.size < 0.9 * universe.length) { console.error(`Dữ liệu thiếu: chỉ ${seriesOf.size}/${universe.length} mã đủ điều kiện (cần ≥ 90 %). Chạy risk-r1-validate.mjs fetch lại. Chưa tiêu lượt OOS.`); process.exit(7); }
if (bench.bars.at(-1).date < last) { console.error(`Dữ liệu thiếu: VN-Index chỉ tới ${bench.bars.at(-1).date}, giai đoạn cần tới ${last}. Chưa tiêu lượt OOS.`); process.exit(7); }
// Dấu OOS dùng một lần: tạo nguyên tử NGAY TRƯỚC khi chấm (sau khi dữ liệu và mẫu đã qua kiểm tra), nên dữ liệu thiếu không làm cháy lượt.
function lockOos() { if (phase !== "oos") return; const c = claimOosLock(lockPath, { prereg: P.id, hash: HASH }); if (!c.ok) { console.error(c.message); process.exit(c.code); } }

let ev, extra = {};
if (model === "anom") {
  const S = buildAnomPanel({ benchBars: bench.bars, seriesOf }).samples.filter((s) => s.date >= from && (phase === "dev" ? s.date <= last : s.date <= last));
  if (!S.some((s) => s.y)) { console.error("Không có mẫu nào có kết cục trong giai đoạn. Chưa tiêu lượt OOS."); process.exit(8); }
  if (preflight) { console.error(`${P.id} preflight đạt: ${seriesOf.size} mã, ${S.filter((s) => s.y).length} mẫu có kết cục.`); process.exit(0); }
  lockOos();
  ev = evaluateAnom2(anomDays(S)); extra = { samples: S.filter((s) => s.y).length };
} else {
  const panel = buildPanel({ benchBars: bench.bars, seriesOf }), labels = relabel(panel, seriesOf);
  const W = walkForward(panel, { lastDate: phase === "dev" ? R1.phases.dev.lastOutcome : R1.phases.oos.lastForecast });
  const cand = "D-LOGIT-1"; // cấu hình D đã chọn trên DEV của r1 (riskStatus.js); E1 chỉ để so sánh
  const S = panel.samples.filter((s) => s.date >= from && s.date <= last);
  if (!S.some((s) => labels.has(`${s.ticker}|${s.date}`))) { console.error("Không có mẫu nào có nhãn trong giai đoạn. Chưa tiêu lượt OOS."); process.exit(8); }
  if (preflight) { console.error(`${P.id} preflight đạt: ${seriesOf.size} mã, ${S.filter((s) => labels.has(`${s.ticker}|${s.date}`)).length} mẫu có nhãn.`); process.exit(0); }
  lockOos();
  ev = evaluateRisk2(riskDays(S, (s) => labels.get(`${s.ticker}|${s.date}`) ?? null, (s) => W.fc.get(s)?.[cand]?.p ?? null)); extra = { samples: S.filter((s) => labels.has(`${s.ticker}|${s.date}`)).length };
}
const report = {
  prereg: P.id, engine: ENGINE, hash: HASH, phase, ranAt: new Date().toISOString(), data: { tickers: seriesOf.size, from: bench.bars[0].date, to: bench.bars.at(-1).date },
  window: { from, to: last }, ...extra, ...ev,
  verdict: phase === "dev" ? "DEV — chỉ mô tả, không phải phán quyết (DEV đã bị nhìn 9 lần)" : `OOS: quyết định ${ev.decision}`,
  survivorship: SURVIVOR, ms: Date.now() - t0,
};
fs.mkdirSync(outDir, { recursive: true });
const out = phase === "dev" ? path.join(outDir, `${model}2-dev-report.json`) : oosPath;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.error(`${P.id} ${phase.toUpperCase()}: ${ev.alerts} cảnh báo · lift ${ev.lift?.toFixed(2)} · quyết định ${ev.decision} · ${report.verdict}`);
console.error(`-> ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
