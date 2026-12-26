// So bản chính và bản GPT trên thư mục giả lập. node compare.mjs <worktree-backend> <dir> <seed>
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
const [backend, dir, seed] = process.argv.slice(2);
const at = (p) => pathToFileURL(`${backend}/src/market/structure/${p}`).href;
const { P3, prepareStock, mean } = await import(at("maR3.js"));
const { collect } = await import(at("emaZonesStudy.js"));
const { rng } = await import(at("ml.js"));
const R = rng(Number(seed)), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
const DAYS = 1400, day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
for (const p of ["pit-ohlc/px", "pa-ohlcv/raw", "pit-2026-11-12"]) fs.mkdirSync(`${dir}/${p}`, { recursive: true });
fs.writeFileSync(`${dir}/pit-ohlc/VNINDEX.json`, JSON.stringify(Array.from({ length: DAYS }, (_, i) => [day(i), 1, 1, 1, 1])));
const list = [];
for (let k = 0; k < 90; k++) {
  const code = `S${String(k).padStart(2, "0")}`, ex = ["HOSE", "HNX", "UPCOM"][k % 3], end = k % 9 === 4 ? 600 + Math.floor(R() * 700) : DAYS;
  list.push({ code, status: end < DAYS ? "delisted" : "listed" });
  let price = 20, drift = 0.001;
  const px = [], raw = [];
  for (let i = 0; i < end; i++) {
    drift = 0.98 * drift + 0.02 * 0.001 + 0.0004 * N();
    const prev = price, lim = ex === "HNX" ? 0.1 : 0.07, u = R();
    let o = prev * Math.exp(drift + 0.008 * N());
    if (u < 0.02) o = prev * (1 + lim); else if (u < 0.05) o = prev * (1 - lim);
    price = Math.round(o * Math.exp(0.012 * N()) * 100) / 100; o = Math.round(o * 100) / 100;
    if (R() < 0.03) { price = prev; continue; }
    const value = (R() < 0.05 ? 1e9 : 1e10) * (1 + 2 * R()), hi = Math.round(Math.max(o, price) * (1 + 0.01 * R()) * 100) / 100, lo = Math.round(Math.min(o, price) * (1 - 0.015 * R()) * 100) / 100;
    const hit = ex === "UPCOM" && u < 0.05;
    px.push([day(i), o, hi, lo, price, price, value, 1000, 0, 0, prev]);
    raw.push([day(i), o, hi, lo, price, prev, hit && u < 0.02 ? o : Math.round(prev * 115) / 100, hit && u >= 0.02 ? o : Math.round(prev * 85) / 100, 1000, value, ex]);
  }
  fs.writeFileSync(`${dir}/pit-ohlc/px/${code}.json`, JSON.stringify(px));
  fs.writeFileSync(`${dir}/pa-ohlcv/raw/${code}.json`, JSON.stringify(raw));
}
fs.writeFileSync(`${dir}/pit-2026-11-12/stocks.json`, JSON.stringify(list));
const dates = Array.from({ length: DAYS }, (_, i) => day(i)), cal = new Map(dates.map((d, i) => [d, i]));
const stocks = list.map(({ code, status }) => prepareStock(code, JSON.parse(fs.readFileSync(`${dir}/pit-ohlc/px/${code}.json`)), new Map(JSON.parse(fs.readFileSync(`${dir}/pa-ohlcv/raw/${code}.json`)).map((r) => [r[0], r])), cal, status === "delisted")).filter((s) => s.n >= P3.minSessions).sort((a, b) => (a.code < b.code ? -1 : 1));
const { events } = collect(stocks, dates);
const theirs = JSON.parse(execFileSync("node", [fileURLToPath(new URL("./verify.mjs", import.meta.url)), dir]).toString());
for (const g of ["G1", "G2", "G3", "G4"]) for (const e of ["A", "B"]) {
  const x = events.filter((v) => v.g === g && v.entry === e), t = theirs[`${g}-${e}`];
  console.log(seed, `${g}-${e}`, "n", x.length, t.n, "ret20", (100 * mean(x.map((v) => v.t.r20))).toFixed(4), (100 * t.ret20).toFixed(4), "d", (100 * mean(x.map((v) => v.d20))).toFixed(4), (100 * t.d).toFixed(4));
}
