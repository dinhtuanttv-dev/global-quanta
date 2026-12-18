// FS-v1 backtest ngược — MÔ TẢ (không cổng, không chỉnh luật). Luật = flowState.ts (bundle esbuild), giá = data.jsonl (MF-r1).
import fs from "node:fs";
import { classifyFlowDay, FLOW_STATES } from "./flowState.mjs";
const HS = [1, 5, 10], B = 2000, SEED = 20261219, COST = 0.006;
const P = fs.readFileSync("data.jsonl", "utf8").split("\n").filter((l) => l.includes('"t":"P"')).map(JSON.parse);
const px = new Map(); for (const p of P) (px.get(p.s) ?? px.set(p.s, []).get(p.s)).push(p);
for (const a of px.values()) a.sort((x, y) => (x.d < y.d ? -1 : 1));
const idx = new Map([...px].map(([s, a]) => [s, new Map(a.map((p, i) => [p.d, i]))]));
const adjC = (p) => (p.ca > 0 ? p.ca : p.c), adjO = (p) => (p.o > 0 ? p.o * adjC(p) / p.c : null);
const elig = (s, i) => { const a = px.get(s); if (!a || i < 60 || !(a[i].c >= 5000)) return false; let t = 0; for (let k = i - 19; k <= i; k++) t += a[k].v > 0 ? a[k].v : 0; return t / 20 >= 5e9; };
const fwd = (s, i, h) => { const a = px.get(s); if (i + h >= a.length) return null; const o = adjO(a[i + 1]); if (!(o > 0)) return null; return adjC(a[i + h]) / o - 1; };
const bc = new Map();
const bench = (d, h) => { const k = d + h; if (bc.has(k)) return bc.get(k); let s = 0, n = 0; for (const [sym, m] of idx) { const i = m.get(d); if (i === undefined || !elig(sym, i)) continue; const r = fwd(sym, i, h); if (r !== null) { s += r; n++; } } const v = n >= 10 ? s / n : null; bc.set(k, v); return v; };
const isoWeek = (d) => { const t = new Date(d + "T00:00:00Z"); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3); return t.toISOString().slice(0, 10); };
function rng(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
function ci(obs) { const n = obs.length; if (n < 30) return { n, mean: n ? obs.reduce((a, o) => a + o.x, 0) / n : null, lo: null, hi: null };
  const mean = obs.reduce((a, o) => a + o.x, 0) / n; const g = new Map(); for (const o of obs) { const w = isoWeek(o.d); (g.get(w) ?? g.set(w, []).get(w)).push(o.x); }
  const G = [...g.values()], r = rng(SEED), ms = []; for (let b = 0; b < B; b++) { let s = 0, c = 0; for (let k = 0; k < G.length; k++) { const a = G[Math.floor(r() * G.length)]; for (const v of a) { s += v; c++; } } ms.push(s / c); }
  ms.sort((a, b) => a - b); return { n, mean, lo: ms[Math.floor(0.025 * B)], hi: ms[Math.floor(0.975 * B) - 1], weeks: G.length }; }
const F = fs.readFileSync("flow.jsonl", "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((x) => !x.meta);
const by = {}; let used = 0, noPx = 0, inel = 0, unk = 0;
for (const f of F) {
  const i = idx.get(f.s)?.get(f.d); if (i === undefined) { noPx++; continue; } if (!elig(f.s, i)) { inel++; continue; }
  const st = classifyFlowDay({ zEffort: f.E, zResult: f.R, zLarge: f.L, logRvol: f.V }); if (!st) { unk++; continue; }
  used++; const o = (by[st.id] ??= Object.fromEntries(HS.map((h) => [h, []])));
  for (const h of HS) { const r = fwd(f.s, i, h), b = bench(f.d, h); if (r !== null && b !== null) o[h].push({ x: r - b, d: f.d }); }
}
const out = { meta: { flowRows: F.length, used, noPx, inel, unk }, states: {} };
for (const [id, o] of Object.entries(by)) out.states[id] = { label: FLOW_STATES[id].label, bias: FLOW_STATES[id].bias, h: Object.fromEntries(HS.map((h) => [h, ci(o[h])])) };
console.log(JSON.stringify(out));
