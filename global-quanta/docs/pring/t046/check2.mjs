// Kiểm phụ (viết SAU khi xem kết quả chính, chỉ mô tả): (a) hàm khoá trần có bắt được phiên nào không; (b) giả dược trước/sau tín hiệu.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { loadBars, WIN } from "./extract.mjs";
const B = "C:/Users/HP/gq-c7/global-quanta/backend/src/market/strategies/";
const V = await import(pathToFileURL(B + "pring/validate.js").href);
const { bootstrapCi } = await import(pathToFileURL(B + "vnBacktest.js").href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const bandOf = (f) => ({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 })[String(f ?? "").toUpperCase()] ?? 0.07;
const uni = new Map(); let lockUp = 0, lockDn = 0, days = 0, lockUpElig = 0;
for (const s of tickers) { const bars = loadBars(s); if (bars.length < 260) continue;
  const elig = V.eligibility(bars).map((ok, t) => ok && bars[t].date >= WIN.from && bars[t].date <= WIN.to);
  for (let i = 1; i < bars.length; i++) { const b = bars[i]; if (b.date < WIN.from || b.date > WIN.to) continue; days++; const ch = b.close / bars[i - 1].close - 1, eq = b.high === b.low, bd = bandOf(b.floor) - 0.005; if (eq && ch >= bd) { lockUp++; if (elig[i]) lockUpElig++; } if (eq && ch <= -bd) lockDn++; }
  uni.set(s, { bars, elig, fwd: { 20: V.forward(bars, 20) } }); }
console.log("phiên", days, "khoá trần", lockUp, "(trong tập đủ điều kiện", lockUpElig, ") khoá sàn", lockDn);
const bench = V.benchmark([...uni.values()], 20);
let ev = []; for (const f of fs.readdirSync("ev")) ev.push(...JSON.parse(fs.readFileSync(path.join("ev", f), "utf8")));
ev = V.dedup(ev).filter((e) => e.kind === "CONFIRMED" && e.group && e.dir === "bull");
// limit-up ở phiên tín hiệu / phiên phá vỡ
const pre = [], post = [], sig = [];
for (const e of ev) { const u = uni.get(e.symbol);
  const xAt = (t) => (u.elig[t] && Number.isFinite(u.fwd[20][t]) && bench.has(u.bars[t].date) ? (u.fwd[20][t] - bench.get(u.bars[t].date)) * 100 - 0.6 : null);
  const avg = (a, b) => { const xs = []; for (let t = a; t <= b; t++) { const x = xAt(t); if (x != null) xs.push(x); } return xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : null; };
  const s0 = xAt(e.t), a = avg(e.t - 20, e.t - 1), b = avg(e.t + 21, e.t + 40);
  if (s0 != null && a != null && b != null) { sig.push({ entryDate: e.date, netPct: s0 }); pre.push({ entryDate: e.date, netPct: a }); post.push({ entryDate: e.date, netPct: b }); } }
const m = (r) => (r.reduce((p, q) => p + q.netPct, 0) / r.length).toFixed(2);
console.log("n", sig.length, "tín hiệu", m(sig), bootstrapCi(sig).mean, "| vào ở 20 phiên TRƯỚC", m(pre), bootstrapCi(pre).mean, "| vào ở phiên t+21..t+40", m(post), bootstrapCi(post).mean);
