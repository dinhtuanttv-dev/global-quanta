// T-047b: phát triển bẫy giảm + độ rộng + chuỗi mô hình. Dữ liệu 2022–2024 ĐÃ NHÌN → chỉ mô tả / xếp ưu tiên.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { loadBars, WIN } from "../t046/extract.mjs";
const B = "C:/Users/HP/gq-c7/global-quanta/backend/src/market/strategies/";
const imp = (p) => import(pathToFileURL(B + p).href);
const V = await imp("pring/validate.js");
const { simulateVnTrade, summarizeTrades } = await imp("vnBacktest.js");
const { preparePattern } = await imp("pring/index.js");
const CH = await imp("cupHandleV2.js"), IH = await imp("ihsV1.js"), BB = await imp("baseBreakoutV2.js"), CS = await imp("canSlimV2.js");
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const uni = new Map();
for (const s of tickers) { const bars = loadBars(s); if (bars.length < 260) continue; const eligRaw = V.eligibility(bars); const elig = eligRaw.map((ok, t) => ok && bars[t].date >= WIN.from && bars[t].date <= WIN.to); uni.set(s, { bars, elig, eligRaw, fwd: { 20: V.forward(bars, 20) }, H: bars.map((b) => b.high), L: bars.map((b) => b.low), C: bars.map((b) => b.close) }); }
const bench = V.benchmark([...uni.values()], 20);
// độ rộng (như tác nhân A): % mã đủ ĐK trên MA50
const cross = new Map();
for (const u of uni.values()) { const C = u.C; let s = 0; for (let t = 0; t < C.length; t++) { s += C[t]; if (t >= 50) s -= C[t - 50]; const d = u.bars[t].date; if (t < 49 || d < "2021-11-01" || d > WIN.to || !u.eligRaw[t]) continue; const a = cross.get(d) ?? [0, 0]; a[1]++; if (C[t] > s / 50) a[0]++; cross.set(d, a); } }
const cd = [...cross.keys()].sort(); const br = new Map(cd.map((d) => [d, cross.get(d)[0] / cross.get(d)[1]]));
const bchg = new Map(cd.map((d, i) => [d, i >= 10 ? br.get(d) - br.get(cd[i - 10]) : NaN]));
let raw = []; for (const f of fs.readdirSync("ev")) raw.push(...JSON.parse(fs.readFileSync(path.join("ev", f), "utf8")));
const conf = raw.filter((e) => e.kind === "CONFIRMED" && e.group);
const bearsBy = new Map(); for (const e of conf.filter((e) => e.dir === "bear")) { if (!bearsBy.has(e.symbol)) bearsBy.set(e.symbol, []); bearsBy.get(e.symbol).push(e); }
const allBy = new Map(); for (const e of conf) { if (!allBy.has(e.symbol)) allBy.set(e.symbol, []); allBy.get(e.symbol).push(e); }
for (const a of allBy.values()) a.sort((p, q) => p.t - q.t);
const bull = V.dedup(raw).filter((e) => e.kind === "CONFIRMED" && e.group && e.dir === "bull").map((e) => ({ ...e, x: V.excessOf(e, uni.get(e.symbol), bench, 20) })).filter((e) => e.x != null);
// ---- thống kê
function blocks(rows) { const by = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(r.x); } return [...by.values()]; }
let seed = 7; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const bm = (c) => { let s = 0, n = 0; for (let k = 0; k < c.length; k++) for (const v of c[Math.floor(rnd() * c.length)]) { s += v; n++; } return s / n; };
const mean = (z) => z.reduce((p, q) => p + q.x, 0) / z.length;
function ci(rows, it = 1000) { if (rows.length < 15) return null; const c = blocks(rows); const o = []; for (let k = 0; k < it; k++) o.push(bm(c)); o.sort((p, q) => p - q); return [o[25], o[974]]; }
// bootstrap GHÉP: lấy lại cùng một tập tháng cho cả hai nhóm (giữ tương quan cùng tháng) — sửa theo phản biện GPT T-047
function cidiff(A, Bs, it = 1000) { if (A.length < 15 || Bs.length < 15) return null; const g = (rows) => { const m = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!m.has(k)) m.set(k, [0, 0]); const v = m.get(k); v[0] += r.x * (r.w ?? 1); v[1] += r.w ?? 1; } return m; };
  const a = g(A), b = g(Bs), ks = [...new Set([...a.keys(), ...b.keys()])]; const o = [];
  for (let k = 0; k < it; k++) { let sa = 0, na = 0, sb = 0, nb = 0; for (let j = 0; j < ks.length; j++) { const key = ks[Math.floor(rnd() * ks.length)]; const x = a.get(key), y = b.get(key); if (x) { sa += x[0]; na += x[1]; } if (y) { sb += y[0]; nb += y[1]; } } if (na && nb) o.push(sa / na - sb / nb); }
  o.sort((p, q) => p - q); return [o[Math.floor(o.length * 0.025)], o[Math.floor(o.length * 0.975)]]; }
const wmean = (z) => z.reduce((p, q) => p + q.x * (q.w ?? 1), 0) / z.reduce((p, q) => p + (q.w ?? 1), 0);
const sim = (rows) => { const tr = []; for (const e of rows) { if (!(e.failLevel > 0) || !(e.targets?.[0] > 0)) continue; const r = simulateVnTrade(preparePattern(uni.get(e.symbol).bars), e.t, { stop: e.failLevel, target: e.targets[0], maxHold: 60 }); if (r.trade) tr.push(r.trade); } const s = summarizeTrades(tr); return { n: s.n, pf: s.profitFactor, avg: s.avgNetPct }; };
const f2 = (v) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(2));
const yrs = (rows) => ["2022", "2023", "2024"].map((y) => { const z = rows.filter((e) => e.date.startsWith(y)); return z.length ? `${y}:${z.length}/${f2(mean(z))}` : `${y}:0`; }).join(" ");
const out = [];
function line(label, rows, ref, doSim = true) { if (!rows.length) { out.push(`| ${label} | 0 |`); return; } const c = ci(rows), d = ref ? cidiff(rows, ref) : null, s = doSim ? sim(rows) : null;
  out.push(`| ${label} | ${rows.length} | ${f2(mean(rows))} | ${c ? `[${f2(c[0])}; ${f2(c[1])}]` : "—"} | ${d ? `[${f2(d[0])}; ${f2(d[1])}]` : "—"} | ${s ? `${s.n}/${f2(s.pf)}/${f2(s.avg)}` : "—"} | ${yrs(rows)} |`); }
const hdr = (t) => out.push(`\n### ${t}\n\n| Nhóm | n | TB x ròng % | KTC 95% (khối tháng) | Chênh so với nhóm đối chiếu, KTC | Mô phỏng luật VN n/PF/TB % | Theo năm n/TB |\n|---|---|---|---|---|---|---|`);
// T-048 mô tả nhanh (2022–2024 ĐÃ NHÌN): bẫy tăng = bull CONFIRMED tại c, f = phiên đầu trong [c+1, c+20] có C < failLevel, chưa chạm T1 tới hết f.
const fx = (u, t, fee) => { const f = u.fwd[20][t], b = bench.get(u.bars[t].date); return Number.isFinite(f) && Number.isFinite(b) ? { x: (f - b) * 100 - fee, raw: f * 100 } : null; };
const trapsBy = new Map(); const BT = [];
const bullRaw = V.dedup(conf.filter((e) => e.dir === "bull"));
for (const e of bullRaw) { const u = uni.get(e.symbol); if (!u || !(e.failLevel > 0) || !(e.targets?.[0] > 0)) continue; let f = null;
  for (let i = e.t + 1; i <= e.t + 20 && i < u.bars.length; i++) { if (u.H[i] >= e.targets[0]) break; if (u.C[i] < e.failLevel) { f = i; break; } }
  e.f = f; if (f != null) { if (!trapsBy.has(e.symbol)) trapsBy.set(e.symbol, []); trapsBy.get(e.symbol).push(f); } }
// BTG-1: người đang giữ — lợi suất T+20 TỪ f (mở f+1 → đóng f+20) nếu vẫn giữ; so với tín hiệu cùng tuổi k chưa thất bại/chưa T1 tại c+k
const trap = [], same = [];
for (const e of bullRaw) { const u = uni.get(e.symbol); if (!u || e.date < WIN.from || e.date > WIN.to) continue;
  if (e.f != null && u.elig[e.f]) { const r = fx(u, e.f, 0); if (r) trap.push({ date: u.bars[e.f].date, k: e.f - e.t, ...r }); } }
const kc = new Map(); for (const r of trap) kc.set(r.k, (kc.get(r.k) ?? 0) + 1); const kn = new Map();
for (const e of bullRaw) { const u = uni.get(e.symbol); if (!u || e.date < WIN.from || e.date > WIN.to || !(e.failLevel > 0)) continue;
  for (let k = 1; k <= 20; k++) { const i = e.t + k; if (i >= u.bars.length) break; if (u.H[i] >= e.targets[0] || u.C[i] < e.failLevel) break; if (!kc.has(k) || !u.elig[i]) continue; const r = fx(u, i, 0); if (r) { same.push({ date: u.bars[i].date, k, ...r }); kn.set(k, (kn.get(k) ?? 0) + 1); } } }
for (const r of same) r.w = kc.get(r.k) / kn.get(r.k);
out.push(`\n### BTG-1 mô tả: giữ tiếp 20 phiên sau khi bẫy tăng được phát hiện (không phí; x = vượt trội so với tập mã)\n\n| Nhóm | n | TB x % | TB tuyệt đối % | KTC x | Chênh x (bẫy − đối chứng), KTC ghép | Theo năm n/TB x |\n|---|---|---|---|---|---|---|`);
const rawm = (z) => z.reduce((p, q) => p + q.raw * (q.w ?? 1), 0) / z.reduce((p, q) => p + (q.w ?? 1), 0);
{ const c = ci(trap), d = cidiff(trap, same); out.push(`| sau bẫy tăng (tại f) | ${trap.length} | ${f2(mean(trap))} | ${f2(rawm(trap))} | [${f2(c[0])}; ${f2(c[1])}] | [${f2(d[0])}; ${f2(d[1])}] | ${yrs(trap)} |`);
  out.push(`| đối chứng: cùng tuổi k, chưa thất bại, chưa T1 (trọng số theo k) | ${same.length} | ${f2(wmean(same))} | ${f2(rawm(same))} | — | — | — |`); }
// BTG-2: tín hiệu mua mới có bẫy tăng cùng mã với 1 ≤ t − f ≤ 20
for (const e of bull) { const fs_ = trapsBy.get(e.symbol) ?? []; e.recentTrap = fs_.some((f) => e.t - f >= 1 && e.t - f <= 20); }
hdr("BTG-2 mô tả: tín hiệu mua mới khi mã vừa có bẫy tăng trong [t−20, t−1]");
const RT = bull.filter((e) => e.recentTrap), NR = bull.filter((e) => !e.recentTrap);
line("có bẫy tăng gần đây", RT, NR); line("không", NR, null);
// tương tác với bẫy giảm (bear CONFIRMED trong [t−20,t])
for (const e of bull) e.bear = (bearsBy.get(e.symbol) ?? []).some((b) => b.t <= e.t && b.t >= e.t - 20);
line("bẫy tăng gần đây + bẫy giảm", bull.filter((e) => e.recentTrap && e.bear), NR, false); line("bẫy tăng gần đây, không bẫy giảm", bull.filter((e) => e.recentTrap && !e.bear), NR, false);
console.log(out.join("\n")); fs.writeFileSync("btg-out.md", out.join("\n"));
