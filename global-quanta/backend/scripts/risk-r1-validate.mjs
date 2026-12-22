// RISK-r1 — kiểm định mô hình rủi ro 20 phiên (docs/quant-models/01_PREREG_RISK-r1.md). Chạy trên PC, không ghi DB, không dùng khoá, 0 đồng.
//   node scripts/risk-r1-validate.mjs fetch <dataDir> [--gateway URL] [--conc 3]   tải /scanner/universe, /sectors/taxonomy, /ta-series 5y (chỉ đọc)
//   node scripts/risk-r1-validate.mjs panel <dataDir>                              đếm mẫu, kiểm dữ liệu (không chạy mô hình)
//   node scripts/risk-r1-validate.mjs dev   <dataDir> <outDir>                       DEV: chọn λ, mô tả kết quả (được chạy)
//   node scripts/risk-r1-validate.mjs oos   <dataDir> <outDir>                       OOS MỘT LẦN — KHOÁ: cần RISK_R1_OOS_APPROVED=1 (chủ dự án duyệt)
// dataDir phải nằm NGOÀI repo (repo công khai, không commit dữ liệu giá), ví dụ C:\Users\HP\gq-data\risk-r1. Thêm --allow-in-repo để bỏ chặn.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPanel } from "../src/market/quant/riskFeatures.js";
import { phaseSamples, scoreDown, scoreVol, selectOnDev, verdictOf, walkForward } from "../src/market/quant/riskWalk.js";
import { CONFIGS, PREREG, RISK_ENGINE, RISK_PREREG_HASH } from "../src/market/quant/riskDefs.js";
import { jointAuthorized } from "../src/market/quant/oosLock.js";

const argv = process.argv.slice(2);
const [phase, dataDir, outDir] = argv;
const opt = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
const SURVIVOR = "Universe chỉ gồm mã đang niêm yết lúc tải (Gateway không có danh sách mã đã huỷ niêm yết): còn thiên lệch sống sót, tỷ lệ sụt mạnh thật có thể cao hơn.";
if (!["fetch", "panel", "dev", "oos"].includes(phase) || !dataDir || (["dev", "oos"].includes(phase) && !outDir)) {
  console.error("Cách dùng: node scripts/risk-r1-validate.mjs <fetch|panel|dev|oos> <dataDir> [outDir]"); process.exit(1);
}

/** Gốc repo (thư mục có .git) chứa script này. */
function repoRoot() {
  let d = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) { if (fs.existsSync(path.join(d, ".git"))) return d; const up = path.dirname(d); if (up === d) break; d = up; }
  return null;
}
const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };
const root = repoRoot();
if (root && inside(path.resolve(dataDir), root) && !argv.includes("--allow-in-repo")) {
  console.error(`dataDir ${path.resolve(dataDir)} nằm trong repo ${root}. Repo công khai: để dữ liệu giá ngoài repo (ví dụ C:\\Users\\HP\\gq-data\\risk-r1).`); process.exit(3);
}

if (phase === "fetch") {
  const G = opt("--gateway", "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
  const conc = Math.max(1, Math.min(6, Number(opt("--conc", 3)) || 3));
  fs.mkdirSync(path.join(dataDir, "bars"), { recursive: true });
  const get = async (u) => { const r = await fetch(`${G}${u}`, { signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`${u} HTTP ${r.status}`); return r.json(); };
  const uni = await get("/api/market/scanner/universe");
  fs.writeFileSync(path.join(dataDir, "universe.json"), JSON.stringify(uni.tickers.map((t) => ({ ticker: t.ticker, exchange: t.exchange }))));
  fs.writeFileSync(path.join(dataDir, "taxonomy.json"), JSON.stringify(await get("/api/market/sectors/taxonomy")));
  const todo = ["VNINDEX", ...uni.tickers.map((t) => t.ticker)].filter((t) => /^[A-Z0-9]{2,10}$/.test(t) && !fs.existsSync(path.join(dataDir, "bars", `${t}.json`)));
  let done = 0; const failed = [];
  const worker = async () => {
    while (todo.length) {
      const t = todo.shift();
      try {
        const j = await get(`/api/market/ta-series?ticker=${t}&range=${PREREG.data.range}&limit=1500`);
        const bars = (j.bars ?? []).filter((b) => !b.partial && b.close > 0).map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, value: b.value, volume: b.volume }));
        fs.writeFileSync(path.join(dataDir, "bars", `${t}.json`), JSON.stringify({ priceBasis: j.priceBasis, bars }));
      } catch (e) { failed.push([t, e.message]); }
      if (++done % 25 === 0) console.error(`đã tải ${done}`);
    }
  };
  await Promise.all(Array.from({ length: conc }, worker));
  fs.writeFileSync(path.join(dataDir, "manifest.json"), JSON.stringify({ prereg: PREREG.id, hash: RISK_PREREG_HASH, gateway: G, fetchedAt: new Date().toISOString(), tickers: uni.tickers.length, failed }, null, 1));
  console.error(`xong: ${done} mã mới, lỗi ${failed.length}${failed.length ? ` (${failed.slice(0, 5).map((x) => x[0]).join(",")})` : ""}. Chạy lại lệnh fetch để tải tiếp mã lỗi.`);
  process.exit(failed.length ? 4 : 0);
}

/** Nạp dữ liệu đã tải: chỉ nhận ADJUSTED_CUMULATIVE. */
function loadData(dir) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
  const bench = load("VNINDEX");
  if (!bench?.bars?.length) throw new Error("Thiếu bars/VNINDEX.json — chạy fetch trước.");
  const universe = read("universe.json");
  const seriesOf = new Map(); let rejected = 0;
  for (const { ticker } of universe) { const s = load(ticker); if (s?.priceBasis === PREREG.data.priceBasis && s.bars.length) seriesOf.set(ticker, s.bars); else rejected++; }
  return { benchBars: bench.bars, seriesOf, universe: universe.length, rejected };
}

const oosPath = outDir ? path.join(outDir, "risk-r1-oos-report.json") : null;
const preflight = argv.includes("--preflight"); // kiểm dữ liệu cho lệnh gộp: không chấm, không cần duyệt
if (phase === "oos" && !preflight) {
  // T-180: OOS RISK-r1 chỉ chạy CÙNG RISK-r2 qua scripts/quant-oos-joint.mjs (một lần nhìn OOS cho cả hai).
  const j = jointAuthorized({ model: "risk", dataDir, env: process.env });
  if (!j.ok) { console.error(j.message); process.exit(j.code); }
  if (process.env[PREREG.phases.oos.approvalEnv] !== "1") { console.error(`OOS RISK-r1 bị KHOÁ: cần chủ dự án duyệt (${PREREG.phases.oos.approvalEnv}=1).`); process.exit(5); }
  if (fs.existsSync(oosPath)) { console.error("OOS RISK-r1 đã chạy một lần — không chạy lại."); process.exit(2); }
}

const t0 = Date.now();
const data = loadData(dataDir);
const panel = buildPanel(data);
const labeled = panel.samples.filter((s) => s.y);
const info = {
  prereg: PREREG.id, engine: RISK_ENGINE, hash: RISK_PREREG_HASH,
  data: { universe: data.universe, tickers: data.seriesOf.size, rejected: data.rejected, from: panel.calendar[0], to: panel.calendar.at(-1), sessions: panel.calendar.length },
  samples: panel.samples.length, labeled: labeled.length, downRate: labeled.length ? Math.round((labeled.reduce((a, s) => a + s.y.d, 0) / labeled.length) * 1e4) / 1e4 : null,
  firstSample: panel.samples[0]?.date ?? null, survivorship: SURVIVOR,
};
if (preflight) {
  const win = PREREG.phases.oos, inWin = labeled.filter((s) => s.date >= win.from && s.date <= win.lastForecast).length;
  if (data.seriesOf.size < 0.9 * data.universe) { console.error(`Dữ liệu thiếu: ${data.seriesOf.size}/${data.universe} mã (cần ≥ 90 %).`); process.exit(7); }
  if (panel.calendar.at(-1) < win.lastForecast) { console.error(`Dữ liệu thiếu: VN-Index tới ${panel.calendar.at(-1)}, cần tới ${win.lastForecast}.`); process.exit(7); }
  if (!inWin) { console.error("Không có mẫu có nhãn trong giai đoạn OOS."); process.exit(8); }
  console.error(`RISK-r1 preflight đạt: ${data.seriesOf.size} mã, ${inWin} mẫu có nhãn trong OOS.`); process.exit(0);
}
if (phase === "panel") { console.log(JSON.stringify(info, null, 1)); console.error(`${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(0); }

// DEV chỉ cần dự báo tới hết DEV; OOS chạy cả lưới (huấn luyện mở rộng đi qua DEV) rồi chấm riêng ngày OOS.
const lastDate = phase === "dev" ? PREREG.phases.dev.lastOutcome : PREREG.phases.oos.lastForecast;
console.error(`${info.data.tickers} mã · lịch ${info.data.from} → ${info.data.to} · ${info.samples} mẫu · walk-forward tới ${lastDate} …`);
const W = walkForward(panel, { lastDate, onRefit: (r) => { if (r.trained) process.stderr.write("."); } });
process.stderr.write("\n");
const dev = phaseSamples(panel, W.fc, "dev");
const selected = selectOnDev(dev, W.fc);
const scored = phase === "dev" ? dev : phaseSamples(panel, W.fc, "oos");
const vol = scoreVol(scored, W.fc, selected.V), down = scoreDown(scored, W.fc, selected.D);
const report = {
  ...info, phase, ranAt: new Date().toISOString(),
  configs: CONFIGS.map((c) => c.id), nTrials: PREREG.nTrials, selected,
  window: { from: scored[0]?.date ?? null, to: scored.at(-1)?.date ?? null, samples: scored.length },
  refits: W.refits,
  vol, down, verdict: verdictOf(vol, down, phase),
  note: phase === "dev" ? "DEV: chỉ mô tả và chọn λ; không chỉnh luật theo kết quả này." : "OOS một lần RISK-r1. Không chạy lại.",
  ms: Date.now() - t0,
};
fs.mkdirSync(outDir, { recursive: true });
const out = phase === "dev" ? path.join(outDir, "risk-r1-dev-report.json") : oosPath;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
const q = vol.qlike;
console.error(`${phase.toUpperCase()} ${scored.length} mẫu · chọn ${selected.V} / ${selected.D} · QLIKE ${selected.V} ${q[selected.V]} | HAR ${q["V-HAR"]} | EWMA ${q["V-EWMA"]} | RV22 ${q["V-RV22"]} · bao phủ ${vol.coverage.rate} · BSS ${down.bss} [${down.bssCi}] · ECE ${down.ece} · AUC ${down.auc}`);
console.error(report.verdict);
console.error(`-> ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
