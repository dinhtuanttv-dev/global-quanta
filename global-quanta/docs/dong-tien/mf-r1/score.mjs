// MF-r1 chấm theo PREREG.md (sha256 f3c72dba…). Đầu vào: tệp JSONL (L = tín hiệu, P = giá ngày). Không có tham số tinh chỉnh.
import fs from "node:fs";
const COST = 0.006, HS = [3, 10, 20], B = 10000, SEED = 20261219;
const lines = fs.readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const sig = lines.filter((x) => x.t === "L" && x.dir === 1 && x.d <= "2026-12-18");
const px = new Map();
for (const p of lines) if (p.t === "P") { if (!px.has(p.s)) px.set(p.s, []); px.get(p.s).push(p); }
for (const a of px.values()) a.sort((x, y) => (x.d < y.d ? -1 : 1));
const idx = new Map([...px].map(([s, a]) => [s, new Map(a.map((p, i) => [p.d, i]))]));
const adjC = (p) => (p.ca > 0 ? p.ca : p.c);
const adjO = (p) => (p.o > 0 ? p.o * adjC(p) / p.c : null);
function eligible(s, i) { // điều kiện mã tại phiên i
  const a = px.get(s); if (i < 60) return false;
  const p = a[i]; if (!(p.c >= 5000)) return false;
  let sum = 0; for (let k = i - 19; k <= i; k++) sum += a[k].v > 0 ? a[k].v : 0;
  return sum / 20 >= 5e9;
}
function fwd(s, i, h) { // vào mở i+1, ra đóng i+h; null nếu thiếu / trần
  const a = px.get(s); if (i + h >= a.length) return { r: null };
  const e = a[i + 1]; const o = adjO(e); if (!(o > 0)) return { r: null };
  if (e.ce > 0 && e.o >= e.ce) return { r: null, ceil: true };
  return { r: adjC(a[i + h]) / o - 1, rc: adjC(a[i + h]) / adjC(a[i]) - 1 };
}
// chuẩn so sánh theo ngày: trung bình đều các mã đủ điều kiện
const benchCache = new Map();
function bench(d, h) {
  const k = d + "|" + h; if (benchCache.has(k)) return benchCache.get(k);
  let s = 0, n = 0;
  for (const [sym, m] of idx) { const i = m.get(d); if (i === undefined || !eligible(sym, i)) continue; const f = fwd(sym, i, h); if (f.r !== null) { s += f.r; n++; } }
  const v = n >= 10 ? s / n : null; benchCache.set(k, v); return v;
}
function rng(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const isoWeek = (d) => { const t = new Date(d + "T00:00:00Z"); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3); const y = t.getUTCFullYear(); const w1 = new Date(Date.UTC(y, 0, 4)); return y + "-" + Math.round(((t - w1) / 864e5 - 3 + ((w1.getUTCDay() + 6) % 7)) / 7 + 1); };
function boot(obs) { // obs: [{x, d}] -> mean, CI95, p one-sided (dời tâm)
  const n = obs.length; if (!n) return null;
  const mean = obs.reduce((s, o) => s + o.x, 0) / n;
  const cl = new Map(); for (const o of obs) { const w = isoWeek(o.d); if (!cl.has(w)) cl.set(w, []); cl.get(w).push(o.x - 0); }
  const groups = [...cl.values()]; const G = groups.length; const r = rng(SEED);
  const means = [];
  for (let b = 0; b < B; b++) { let s = 0, c = 0; for (let g = 0; g < G; g++) { const arr = groups[Math.floor(r() * G)]; for (const v of arr) { s += v; c++; } } means.push(s / c); }
  means.sort((a, b) => a - b);
  const lo = means[Math.floor(0.025 * B)], hi = means[Math.floor(0.975 * B) - 1];
  const p1 = means.filter((m) => m - mean >= mean).length / B;
  return { n, clusters: G, mean, lo, hi, p: p1 };
}
function run(list, label, benchFn) {
  const out = {};
  let ceil = 0, inelig = 0, noPx = 0;
  const kept = [];
  for (const g of list) { const m = idx.get(g.s); const i = m?.get(g.d); if (i === undefined) { noPx++; continue; } if (!eligible(g.s, i)) { inelig++; continue; } kept.push({ ...g, i }); }
  for (const h of HS) {
    const obs = [];
    for (const g of kept) { const f = fwd(g.s, g.i, h); if (f.ceil) { if (h === 10) ceil++; continue; } if (f.r === null) continue; const b = benchFn(g.d, h, g); if (b === null) continue; obs.push({ x: f.r - COST - b, d: g.d, rc: f.rc, r: f.r }); }
    const st = boot(obs);
    let halves = null;
    if (obs.length) { const ds = obs.map((o) => o.d).sort(); const med = ds[Math.floor(ds.length / 2)]; const a = obs.filter((o) => o.d < med), b2 = obs.filter((o) => o.d >= med); const mm = (z) => (z.length ? z.reduce((s, o) => s + o.x, 0) / z.length : null); halves = [mm(a), mm(b2)]; }
    out[h] = { ...st, halves, h2: h === 10 ? boot(obs.map((o) => ({ x: o.rc - o.r, d: o.d }))) : undefined };
  }
  return { label, signals: list.length, noPx, inelig, ceilT10: ceil, out };
}
const primary = run(sig, "chính (trung bình đều mã đủ điều kiện)", (d, h) => bench(d, h));
// Holm trên 3 kỳ hạn
const ps = HS.map((h) => ({ h, p: primary.out[h]?.p ?? 1 })).sort((a, b) => a.p - b.p);
let run_max = 0; const holm = {}; ps.forEach((x, k) => { run_max = Math.max(run_max, Math.min(1, x.p * (HS.length - k))); holm[x.h] = run_max; });
const t10 = primary.out[10];
const gates = { n200: (t10?.n ?? 0) >= 200, meanPos: (t10?.mean ?? -1) > 0, ciLoPos: (t10?.lo ?? -1) > 0, halvesPos: !!t10?.halves && t10.halves.every((v) => v !== null && v > 0), holm: holm[10] < 0.05 };
// độ vững: bỏ lặp 10 phiên; so VN-Index
const dedup = []; const lastKept = new Map();
for (const g of [...sig].sort((a, b) => (a.d < b.d ? -1 : 1))) { const i = idx.get(g.s)?.get(g.d); if (i === undefined) continue; const L = lastKept.get(g.s); if (L !== undefined && i - L <= 10) continue; lastKept.set(g.s, i); dedup.push(g); }
const vni = px.get("VNINDEX");
const vnBench = (d, h) => { const m = idx.get("VNINDEX"); const i = m?.get(d); if (i === undefined || i + h >= vni.length) return null; const o = adjO(vni[i + 1]); return o > 0 ? adjC(vni[i + h]) / o - 1 : null; };
const res = { primary, holm, gates, verdict: Object.values(gates).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT", robust: { dedup: run(dedup, "bỏ lặp 10 phiên", (d, h) => bench(d, h)), vnindex: vni ? run(sig, "so VN-Index", vnBench) : "không có VNINDEX trong ảnh chụp" }, meta: lines.find((x) => x.t === "M") };
console.log(JSON.stringify(res, null, 1));
