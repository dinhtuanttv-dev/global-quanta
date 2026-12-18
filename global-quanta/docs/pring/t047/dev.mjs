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
// ---- A. bẫy giảm: thuộc tính tín hiệu bán gần nhất trong [t−20, t]
for (const e of bull) {
  const u = uni.get(e.symbol); const bs = (bearsBy.get(e.symbol) ?? []).filter((b) => b.t <= e.t && b.t >= e.t - 20);
  e.bear = bs.length ? bs[bs.length - 1] : null; e.nBear = bs.length;
  if (e.bear) { const b = e.bear; e.lag = e.t - b.t; let mn = Infinity, mx = -Infinity; for (let i = b.t + 1; i <= e.t; i++) { mn = Math.min(mn, u.L[i]); mx = Math.max(mx, u.C[i]); }
    e.bearFailed = mx > b.failLevel; e.bearHitT1 = mn <= b.targets[0]; e.sameFam = b.family === e.family; e.depth = b.level > 0 ? 1 - mn / b.level : NaN; }
  const t = e.t; e.r20 = t >= 20 ? u.C[t] / u.C[t - 20] - 1 : NaN; e.bc = bchg.get(e.date);
}
const Y = bull.filter((e) => e.bear), N = bull.filter((e) => !e.bear);
hdr("A1. Bẫy giảm: định nghĩa gốc (tín hiệu BÁN CONFIRMED cùng mã trong [t−20, t])");
line("Tất cả tín hiệu mua", bull, null); line("Có bẫy giảm", Y, N); line("Không có", N, null);
hdr("A2. Bẫy giảm: theo độ trễ từ tín hiệu bán tới tín hiệu mua");
for (const [a, b] of [[0, 5], [6, 10], [11, 20]]) line(`trễ ${a}–${b} phiên`, Y.filter((e) => e.lag >= a && e.lag <= b), N);
hdr("A3. Bẫy giảm: tín hiệu bán đã thất bại chính thức chưa (đóng cửa vượt failLevel của mô hình giảm)");
line("bán ĐÃ thất bại", Y.filter((e) => e.bearFailed), N); line("bán CHƯA thất bại", Y.filter((e) => !e.bearFailed), N);
hdr("A4. Bẫy giảm: giá đã chạm mục tiêu 1 của mô hình giảm chưa (bán thành công rồi đảo chiều)");
line("đã chạm T1 giảm", Y.filter((e) => e.bearHitT1), N); line("chưa chạm", Y.filter((e) => !e.bearHitT1), N);
hdr("A5. Bẫy giảm: cùng họ mô hình hay khác họ");
line("cùng họ", Y.filter((e) => e.sameFam), N); line("khác họ", Y.filter((e) => !e.sameFam), N);
hdr("A6. Kiểm cơ chế: có phải chỉ là hồi về trung bình? Khớp theo bậc ba lợi suất 20 phiên");
const r20s = bull.map((e) => e.r20).filter(Number.isFinite).sort((a, b) => a - b); const q1 = r20s[Math.floor(r20s.length / 3)], q2 = r20s[Math.floor(2 * r20s.length / 3)];
for (const [lab, f] of [["r20 thấp", (e) => e.r20 < q1], ["r20 giữa", (e) => e.r20 >= q1 && e.r20 < q2], ["r20 cao", (e) => e.r20 >= q2]]) { line(`${lab} · có bẫy`, Y.filter(f), N.filter(f), false); line(`${lab} · không`, N.filter(f), null, false); }
// placebo: mọi ngày-mã đủ ĐK trong 1–20 phiên sau tín hiệu bán CONFIRMED, KHÔNG có tín hiệu mua Pring trong [t−20, t+0]
const bullDays = new Set(conf.filter((e) => e.dir === "bull").map((e) => `${e.symbol}|${e.t}`));
const plac = [];
for (const [s, bs] of bearsBy) { const u = uni.get(s); if (!u) continue; const seen = new Set();
  for (const b of bs) for (let t = b.t + 1; t <= b.t + 20 && t < u.bars.length; t++) { if (seen.has(t) || !u.elig[t]) continue; let has = false; for (let k = t - 20; k <= t; k++) if (bullDays.has(`${s}|${k}`)) { has = true; break; } if (has) continue; seen.add(t);
    const f = u.fwd[20][t], bb = bench.get(u.bars[t].date); if (Number.isFinite(f) && Number.isFinite(bb)) plac.push({ date: u.bars[t].date, x: (f - bb) * 100 - 0.6 }); } }
hdr("A7. Giả dược: mua ngày bất kỳ trong 1–20 phiên sau tín hiệu bán, không có tín hiệu mua Pring");
line("giả dược sau tín hiệu bán (mọi ngày)", plac, null, false); line("bẫy giảm thật (so với giả dược)", Y, plac, false);
// A8 (sửa theo phản biện): giả dược khớp ĐÚNG độ trễ L (1–20) và trọng số để phân bố trễ giống nhóm thật; mỗi đợt bán đóng góp tổng trọng số 1/ngày-trễ; nhóm thật bỏ trễ 0
{ const realL = Y.filter((e) => e.lag >= 1); const cntL = new Map(); for (const e of realL) cntL.set(e.lag, (cntL.get(e.lag) ?? 0) + 1);
  const pl = []; const byL = new Map();
  for (const [s, bs] of bearsBy) { const u = uni.get(s); if (!u) continue; for (const b of bs) for (let L = 1; L <= 20; L++) { const t = b.t + L; if (t >= u.bars.length || !u.elig[t]) continue; let has = false; for (let k = t - 20; k <= t; k++) if (bullDays.has(`${s}|${k}`)) { has = true; break; } if (has) continue;
    const f = u.fwd[20][t], bb = bench.get(u.bars[t].date); if (!Number.isFinite(f) || !Number.isFinite(bb)) continue; const r = { date: u.bars[t].date, x: (f - bb) * 100 - 0.6, L }; pl.push(r); byL.set(L, (byL.get(L) ?? 0) + 1); } }
  for (const r of pl) r.w = (cntL.get(r.L) ?? 0) / byL.get(r.L);
  hdr("A8. Giả dược khớp độ trễ (1–20), trọng số theo phân bố trễ của nhóm thật; nhóm thật bỏ trễ 0");
  out.push(`| giả dược khớp trễ (TB có trọng số) | ${pl.length} | ${f2(wmean(pl))} | — | — | — | — |`);
  line("bẫy giảm thật, trễ 1–20 (so với giả dược khớp)", realL, pl, false);
  const pl05 = pl.filter((r) => r.L <= 5).map((r) => ({ ...r })); const real05 = realL.filter((e) => e.lag <= 5);
  out.push(`| giả dược trễ 1–5 (TB có trọng số) | ${pl05.length} | ${f2(wmean(pl05))} | — | — | — | — |`);
  line("bẫy giảm thật, trễ 1–5 (so với giả dược trễ 1–5)", real05, pl05, false);
  line("bẫy giảm, trễ 0 (bán và mua cùng phiên)", Y.filter((e) => e.lag === 0), N, false); }
// ---- B. độ rộng
hdr("B1. Độ rộng: breadthChg10 (thay đổi % mã trên MA50 trong 10 phiên)");
const bA = bull.filter((e) => e.bc <= 0), bBm = bull.filter((e) => e.bc > 0 && e.bc <= 0.05), bC = bull.filter((e) => e.bc > 0.05);
line("≤ 0", bA, null); line("0–0,05", bBm, bA); line("> 0,05", bC, bA);
// độ rộng tốt có giúp danh mục toàn thị trường (không trừ chuẩn) không? = định thời thị trường
const mk = []; for (const d of cd) { if (d < WIN.from) continue; const i = cd.indexOf(d); }
const uniFwd = new Map(); for (const u of uni.values()) for (let t = 0; t < u.bars.length; t++) { if (!u.elig[t] || !Number.isFinite(u.fwd[20][t])) continue; const d = u.bars[t].date; const a = uniFwd.get(d) ?? [0, 0]; a[0] += u.fwd[20][t]; a[1]++; uniFwd.set(d, a); }
const mrow = [...uniFwd].map(([d, [s, n]]) => ({ date: d, x: (s / n) * 100, bc: bchg.get(d) })).filter((r) => Number.isFinite(r.bc));
hdr("B2. Định thời thị trường: lợi suất TUYỆT ĐỐI T+20 của cả tập mã (chưa phí) theo breadthChg10");
line("≤ 0", mrow.filter((r) => r.bc <= 0), null, false); line("0–0,05", mrow.filter((r) => r.bc > 0 && r.bc <= 0.05), mrow.filter((r) => r.bc <= 0), false); line("> 0,05", mrow.filter((r) => r.bc > 0.05), mrow.filter((r) => r.bc <= 0), false);
hdr("B3. Kết hợp bẫy giảm × độ rộng (> 0)");
for (const [l, f] of [["bẫy + độ rộng tăng", (e) => e.bear && e.bc > 0], ["bẫy, độ rộng không tăng", (e) => e.bear && !(e.bc > 0)], ["không bẫy + độ rộng tăng", (e) => !e.bear && e.bc > 0], ["không cái nào", (e) => !e.bear && !(e.bc > 0)]]) line(l, bull.filter(f), bull.filter((e) => !e.bear && !(e.bc > 0)));
// ---- C. chuỗi mô hình Pring
for (const e of bull) { const u = uni.get(e.symbol); const prev = (allBy.get(e.symbol) ?? []).filter((p) => p.dir === "bull" && p.t < e.t && p.t >= e.t - 120 && p.key !== e.key);
  const p = prev.length ? prev[prev.length - 1] : null; e.prevState = "none";
  if (p) { let st = "pending"; for (let i = p.t + 1; i <= e.t; i++) { if (u.C[i] < p.failLevel) { st = "fail"; break; } if (u.H[i] >= p.targets[0]) { st = "hit"; break; } } e.prevState = st; e.prevFam = p.family; } }
hdr("C1. Tiếp diễn: tín hiệu mua có tín hiệu mua trước đó (≤ 120 phiên) — trạng thái lệnh trước tại t");
const none = bull.filter((e) => e.prevState === "none");
for (const s of ["none", "hit", "pending", "fail"]) line({ none: "không có tín hiệu trước", hit: "trước đã đạt T1 (tiếp diễn)", pending: "trước đang mở", fail: "trước đã thủng failLevel" }[s], bull.filter((e) => e.prevState === s), s === "none" ? null : none);
// C2. dự báo mô hình tiếp theo: sau mỗi CONFIRMED, CONFIRMED kế tiếp (≤ 60 phiên) cùng hướng hay ngược hướng?
const trans = {}; let tot = 0;
for (const a of allBy.values()) for (let i = 0; i < a.length; i++) { const e = a[i]; const nx = a.slice(i + 1).find((q) => q.t > e.t && q.t <= e.t + 60 && q.key !== e.key); const k = `${e.dir}|${e.group}`; trans[k] ??= { n: 0, none: 0, same: 0, opp: 0, fam: {} }; const T = trans[k]; T.n++; tot++;
  if (!nx) T.none++; else { if (nx.dir === e.dir) T.same++; else T.opp++; const f = `${nx.dir}:${nx.group}`; T.fam[f] = (T.fam[f] ?? 0) + 1; } }
out.push(`\n### C2. Ma trận chuyển tiếp: CONFIRMED tiếp theo trong 60 phiên (mọi tín hiệu Pring CONFIRMED 2022–2024, chưa khử trùng)\n\n| Hiện tại | n | không có | cùng hướng | ngược hướng | nhóm tiếp theo hay gặp nhất |\n|---|---|---|---|---|---|`);
for (const [k, T] of Object.entries(trans).sort()) { const top = Object.entries(T.fam).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f, c]) => `${f} ${((100 * c) / T.n).toFixed(0)}%`).join(", "); out.push(`| ${k} | ${T.n} | ${((100 * T.none) / T.n).toFixed(0)}% | ${((100 * T.same) / T.n).toFixed(0)}% | ${((100 * T.opp) / T.n).toFixed(0)}% | ${top} |`); }
// ---- D. liên kết engine khác trong dự án: phá vỡ Cốc tay cầm v2 / IHS / Nền phá vỡ v2 trong [t−20, t]
const prep = new Map(); const t0 = Date.now(); let calls = 0;
for (const e of bull) { const u = uni.get(e.symbol); if (!prep.has(e.symbol)) prep.set(e.symbol, { cs: CS.prepareCs(u.bars), ih: IH.prepareIhs(u.bars), bb: BB.prepareV2(u.bars), memo: new Map() });
  const P = prep.get(e.symbol); e.cup = false; e.ihs = false; e.base = false;
  for (let t = e.t - 20; t <= e.t; t++) { let m = P.memo.get(t); if (!m) { calls++; m = { cup: !!CH.detectCupHandleV2(P.cs, t, { breakoutOnly: true }), ihs: IH.detectIhs(P.ih, t)?.status === "BREAKOUT", base: BB.evaluateV2(P.bb, t)?.status === "BREAKOUT" }; P.memo.set(t, m); }
    if (m.cup) e.cup = true; if (m.ihs) e.ihs = true; if (m.base) e.base = true; } }
console.error("engine calls", calls, "ms", Date.now() - t0);
hdr("D1. Hợp lưu với engine khác: có phá vỡ của engine đó trong [t−20, t]");
const noneEng = bull.filter((e) => !e.cup && !e.ihs && !e.base);
line("không có engine nào", noneEng, null);
line("+ Cốc tay cầm v2", bull.filter((e) => e.cup), noneEng); line("+ IHS", bull.filter((e) => e.ihs), noneEng); line("+ Nền phá vỡ v2", bull.filter((e) => e.base), noneEng);
line("≥ 2 engine khác", bull.filter((e) => e.cup + e.ihs + e.base >= 2), noneEng);
line("bẫy giảm + ≥ 1 engine", bull.filter((e) => e.bear && (e.cup || e.ihs || e.base)), N);
fs.writeFileSync("dev-out.md", out.join("\n")); console.log(out.join("\n"));
