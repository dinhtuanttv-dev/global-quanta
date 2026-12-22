// THĂM DÒ 8 (chỉ DEV): so sánh NGANG NGÂN SÁCH (cùng số cảnh báo/ngày) — điểm "xác nhận" (thống kê thứ tự) vs khối lượng vs điểm r1.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildAnomPanel, anomPhase } = await imp("anomaly.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const S = anomPhase(buildAnomPanel({ benchBars: bench.bars, seriesOf }).samples, "dev"); const base = S.reduce((a, s) => a + s.y.hit, 0) / S.length;
const Z = (s) => [s.z.volume ?? -9, s.z.range ?? -9, Math.abs(s.z.excess ?? 0)];
const second = (s) => Z(s).sort((a, b) => b - a)[1];
const third = (s) => Z(s).sort((a, b) => b - a)[2];
const rankers = { "điểm r1 (max 4 z)": (s) => s.score, "z khối lượng": (s) => s.z.volume ?? -9, "xác nhận: lớn thứ 2 của {v,r,e}": second, "xác nhận mạnh: nhỏ nhất của {v,r,e}": third, "min(v, max(r,e))": (s) => Math.min(s.z.volume ?? -9, Math.max(s.z.range ?? -9, Math.abs(s.z.excess ?? 0))) };
const by = new Map(); for (const s of S) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
const days = by.size; console.log(`nền ${pct(base)}, ${days} ngày, ngân sách k cảnh báo/ngày (đúng k, không thiếu — ngày nào cũng đủ k mã):`);
for (const k of [1, 2, 4, 8]) { console.log(`\nk=${k}/ngày`); for (const [n, f] of Object.entries(rankers)) { let h = 0, c = 0; const per = []; for (const a of by.values()) { const top = [...a].sort((x, y) => f(y) - f(x) || (x.ticker < y.ticker ? -1 : 1)).slice(0, k); const hh = top.reduce((x, s) => x + s.y.hit, 0); h += hh; c += top.length; per.push([hh, top.length]); }
  // bootstrap theo khối 20 ngày
  const blocks = []; for (let i = 0; i < per.length; i += 20) blocks.push(per.slice(i, i + 20)); let seed = 20261222; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const rs = [];
  for (let b = 0; b < 500; b++) { let H = 0, N = 0; for (let i = 0; i < blocks.length; i++) for (const [x, y] of blocks[Math.floor(rnd() * blocks.length)]) { H += x; N += y; } rs.push(H / N); } rs.sort((a, b) => a - b);
  console.log(`  ${n.padEnd(38)} trúng=${pct(h / c).padStart(6)} lift=${(h / c / base).toFixed(2)} KTC95[${pct(rs[12])};${pct(rs[487])}]`); } }
