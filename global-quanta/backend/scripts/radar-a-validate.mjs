// Radar dẫn dắt ngành A-r1 — kiểm định lịch sử (docs/radar-a/01_PREREG_A-r1.md §3). Không ghi DB, không dùng khoá.
//   node scripts/radar-a-validate.mjs fetch <dataDir> [--gateway URL] [--conc 3]   tải /scanner/universe, /sectors/taxonomy, /ta-series 5y
//   node scripts/radar-a-validate.mjs dev   <dataDir> <outDir>                       DEV: ngày quyết định có t+21 ≤ 31/12/2024 (được chạy)
//   node scripts/radar-a-validate.mjs oos   <dataDir> <outDir>                       OOS MỘT LẦN — KHOÁ: cần RADAR_A_OOS_APPROVED=1 (chủ dự án duyệt)
// Lưới cân bằng cố định: ce0 = phiên lịch đầu tiên (từ 252) có ≥ 100 mã trong universe, rồi mỗi 20 phiên. DEV và OOS dùng chung lưới.
import fs from "node:fs";
import path from "node:path";
import { prepareAlpha } from "../src/market/alpha/factors.js";
import { universeAt } from "../src/market/radar/radarEngine.js";
import { evaluateGates, simulate } from "../src/market/radar/radarSim.js";
import { PORTFOLIO, PREREG, RADAR_ENGINE, RADAR_PREREG_HASH } from "../src/market/radar/radarDefs.js";

const [phase, dataDir, outDir] = process.argv.slice(2);
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
if (!["fetch", "dev", "oos"].includes(phase) || !dataDir || (phase !== "fetch" && !outDir)) {
  console.error("Cách dùng: node scripts/radar-a-validate.mjs <fetch|dev|oos> <dataDir> [outDir]"); process.exit(1);
}

if (phase === "fetch") {
  const G = opt("--gateway", "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
  const conc = Number(opt("--conc", 3));
  fs.mkdirSync(path.join(dataDir, "bars"), { recursive: true });
  const get = async (u) => { const r = await fetch(`${G}${u}`, { signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`${u} HTTP ${r.status}`); return r.json(); };
  const uni = await get("/api/market/scanner/universe");
  fs.writeFileSync(path.join(dataDir, "universe.json"), JSON.stringify(uni.tickers.map((t) => ({ ticker: t.ticker, exchange: t.exchange }))));
  fs.writeFileSync(path.join(dataDir, "taxonomy.json"), JSON.stringify(await get("/api/market/sectors/taxonomy")));
  const todo = ["VNINDEX", ...uni.tickers.map((t) => t.ticker)].filter((t) => !fs.existsSync(path.join(dataDir, "bars", `${t}.json`)));
  let done = 0, failed = [];
  const worker = async () => {
    while (todo.length) {
      const t = todo.shift();
      try {
        const j = await get(`/api/market/ta-series?ticker=${t}&range=5y&limit=1500`);
        const bars = (j.bars ?? []).filter((b) => !b.partial && b.close > 0).map((b) => ({ date: b.date, close: b.close, high: b.high, low: b.low, value: b.value, volume: b.volume }));
        fs.writeFileSync(path.join(dataDir, "bars", `${t}.json`), JSON.stringify({ priceBasis: j.priceBasis, bars }));
      } catch (e) { failed.push([t, e.message]); }
      if (++done % 25 === 0) console.error(`đã tải ${done}`);
    }
  };
  await Promise.all(Array.from({ length: conc }, worker));
  console.error(`xong: ${done} mã, lỗi ${failed.length}${failed.length ? ` (${failed.slice(0, 5).map((x) => x[0]).join(",")})` : ""}`);
  process.exit(failed.length ? 4 : 0);
}

const oosPath = path.join(outDir, "radar-a-oos-report.json");
if (phase === "oos") {
  if (process.env[PREREG.phases.oos.approvalEnv] !== "1") { console.error(`OOS A-r1 bị KHOÁ: cần chủ dự án duyệt (${PREREG.phases.oos.approvalEnv}=1).`); process.exit(5); }
  if (fs.existsSync(oosPath)) { console.error("OOS A-r1 đã chạy một lần — không chạy lại."); process.exit(2); }
}
fs.mkdirSync(outDir, { recursive: true });
const t0 = Date.now();
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
const universe = read("universe.json"), tax = read("taxonomy.json");
const load = (t) => { const f = path.join(dataDir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const benchBars = load("VNINDEX").bars;
const seriesOf = new Map();
for (const { ticker } of universe) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const sectorOf = new Map(Object.entries(tax.symbols ?? {}).map(([t, v]) => [t, v?.l2 ?? null]));
const data = prepareAlpha({ seriesOf, benchBars, sectorOf });
const D = data.cal.dates, last = D.length - 1;
let ce0; for (ce0 = 252; ce0 <= last && universeAt(data, ce0).length < PREREG.gates.G1.minNames; ce0++);
const grid = []; for (let c = ce0; c + 1 + PORTFOLIO.horizon <= last; c += PORTFOLIO.rebalance) grid.push(c);
const devEnd = PREREG.phases.dev.lastOutcome, oosFrom = PREREG.phases.oos.from;
const outcomeDate = (c) => D[c + 1 + PORTFOLIO.horizon];
const devCes = grid.filter((c) => outcomeDate(c) <= devEnd);
console.error(`${data.items.length} mã · lịch ${D[0]} → ${D[last]} · lưới từ ${D[ce0]} (${grid.length} kỳ) · DEV ${devCes.length} kỳ · ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// Giữ liên tục danh mục: OOS mô phỏng cả lưới từ đầu (danh mục nắm giữ đi qua DEV), chỉ CHẤM các kỳ quyết định ≥ oosFrom.
const ces = phase === "dev" ? devCes : grid;
const sim = simulate(data, ces);
const windows = phase === "dev" ? sim.windows : sim.windows.filter((w) => w.date >= oosFrom);
const ev = evaluateGates(windows, { phase });
const report = {
  prereg: PREREG.id, engine: RADAR_ENGINE, hash: RADAR_PREREG_HASH, phase, ranAt: new Date().toISOString(),
  data: { tickers: data.items.length, from: D[0], to: D[last], gridFrom: D[ce0], source: "Gateway /ta-series 5y ADJUSTED_CUMULATIVE, universe hiện tại (thiên lệch sống sót)" },
  windows: windows.length, firstDecision: windows[0]?.date ?? null, lastDecision: windows.at(-1)?.date ?? null,
  ...ev,
  series: windows.map((w) => ({ date: w.date, n: w.n, regime: w.regime, uni: w.uni, A1: w.A1.net, A0: w.A0.net, mom: w.mom.net, placebo: w.placebo, toA1: w.A1.to, icA1: w.icA1, icA0: w.icA0 })),
  note: phase === "dev" ? "DEV: chỉ mô tả, không phải bằng chứng; không chỉnh tham số theo kết quả này." : "OOS một lần A-r1.",
  ms: Date.now() - t0,
};
const out = phase === "dev" ? path.join(outDir, "radar-a-dev-report.json") : oosPath;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
const g = ev.gates;
console.error(`${phase.toUpperCase()} ${windows.length} kỳ · A1−uni ${g.G2.mean} [${g.G2.lo}, ${g.G2.hi}] · A1−placebo ${g.G3.mean} [${g.G3.lo}, ${g.G3.hi}] · A1−A0 ${g.G7.mean} [${g.G7.lo}, ${g.G7.hi}] · DSR ${g.G5.prob ?? "—"} · turnover ${g.G6.meanTurnover} · ${ev.verdict}`);
console.error(`-> ${out}`);
