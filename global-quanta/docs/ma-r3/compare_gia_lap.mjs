// So bản chính và bản GPT trên thư mục giả lập. node compare.mjs <worktree-backend> <dir> <seed>
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
const [backend, dir, seed] = process.argv.slice(2);
const at = (p) => pathToFileURL(`${backend}/src/market/structure/${p}`).href;
const { P3, prepareStock, mean } = await import(at("maR3.js"));
const { buildStudy, icSeries, run, PORTFOLIOS } = await import(at("maR3Study.js"));
const { rng } = await import(at("ml.js"));
const R = rng(Number(seed)), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
const DAYS = 1000, day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
for (const p of ["pit-ohlc/px", "pa-ohlcv/raw", "pit-2026-11-12"]) fs.mkdirSync(`${dir}/${p}`, { recursive: true });
fs.writeFileSync(`${dir}/pit-ohlc/VNINDEX.json`, JSON.stringify(Array.from({ length: DAYS }, (_, i) => [day(i), 1, 1, 1, 1])));
const list = [];
for (let k = 0; k < 90; k++) {
  const code = `S${String(k).padStart(2, "0")}`, ex = ["HOSE", "HNX", "UPCOM"][k % 3], end = k % 9 === 4 ? 500 + Math.floor(R() * 400) : DAYS;
  list.push({ code, status: end < DAYS ? "delisted" : "listed" });
  let price = 20, drift = 0;
  const px = [], raw = [];
  for (let i = 0; i < end; i++) {
    drift = 0.98 * drift + 0.0005 * N();
    const prev = price;
    let o = prev * Math.exp(drift + 0.012 * N());
    const u = R(), lim = ex === "HNX" ? 0.1 : 0.07;
    if (u < 0.04) o = prev * (1 + lim); else if (u < 0.08) o = prev * (1 - lim);
    price = Math.round(o * Math.exp(0.012 * N()) * 100) / 100; o = Math.round(o * 100) / 100;
    if (R() < 0.04) { price = prev; continue; }
    const value = (R() < 0.1 ? 1e9 : 1e10) * (1 + R()), ceil = Math.round(prev * 1.15 * 100) / 100, floor = Math.round(prev * 0.85 * 100) / 100;
    const hit = ex === "UPCOM" && u < 0.08;
    px.push([day(i), o, Math.max(o, price), Math.min(o, price), price, price, value, 1000, 0, 0, prev]);
    raw.push([day(i), o, o, o, price, prev, hit && u < 0.04 ? o : ceil, hit && u >= 0.04 ? o : floor, 1000, value, ex]);
  }
  fs.writeFileSync(`${dir}/pit-ohlc/px/${code}.json`, JSON.stringify(px));
  fs.writeFileSync(`${dir}/pa-ohlcv/raw/${code}.json`, JSON.stringify(raw));
}
fs.writeFileSync(`${dir}/pit-2026-11-12/stocks.json`, JSON.stringify(list));
const cal = new Map(Array.from({ length: DAYS }, (_, i) => [day(i), i]));
const stocks = list.map(({ code, status }) => prepareStock(code, JSON.parse(fs.readFileSync(`${dir}/pit-ohlc/px/${code}.json`)), new Map(JSON.parse(fs.readFileSync(`${dir}/pa-ohlcv/raw/${code}.json`)).map((r) => [r[0], r])), cal, status === "delisted")).filter((s) => s.n >= P3.minSessions);
const study = buildStudy(stocks, DAYS), sim = Object.fromEntries(["S0", "mom", "universe"].map((k) => [k, run(study, PORTFOLIOS[k])]));
const mine = { firstSignal: day(study.t0), periods: study.periods.length, icMean: mean(icSeries(study, (x) => x.S0)), blocks: sim.S0.blocks.length, ...Object.fromEntries(Object.entries(sim).map(([k, v]) => [k, mean(v.blocks)])) };
const theirs = JSON.parse(execFileSync("node", [fileURLToPath(new URL("./verify.mjs", import.meta.url)), dir, "--no-sha"]).toString());
console.log("seed", seed, JSON.stringify(sim.S0.stats));
for (const k of Object.keys(mine)) console.log(k.padEnd(12), mine[k], theirs[k], typeof mine[k] === "number" ? Math.abs(mine[k] - theirs[k]).toExponential(1) : mine[k] === theirs[k]);
