// Wyckoff Pro · WP7 — kiểm định đặt trước WY-r1, chạy MỘT lần (backend/src/market/wyckoff/WY-r1-prereg.md, tệp 07).
//   Từ chối chạy nếu: tệp đặt trước chưa commit / có sửa chưa commit; mã băm nhãn, cấu hình hoặc mã nguồn engine khác tệp đặt trước.
//   Chạy:      npx vite-node scripts/wyckoff-wyr1.ts --hist=<thư mục giai đoạn 1>,<thư mục giai đoạn 2>
//   Mã băm:    ... --hashes → in mã băm cấu hình / mã nguồn / nhãn để ghi vào tệp đặt trước.
//   Thử ống:   ... --dry  → KHÔNG cần tệp đặt trước, chỉ chấm giai đoạn 1 TRONG MẪU, chỉ in số tín hiệu (không in lợi suất).
//   Kết quả:   src/lib/quant-core/wyckoffPro/eval/wy-r1-result.json + bảng in ra màn hình.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import gold1 from "../src/lib/quant-core/wyckoffPro/gold/wp0.gold.json";
import gold2 from "../src/lib/quant-core/wyckoffPro/gold/wp0s2.gold.json";
import type { GoldFrame, WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { poolScores, scoreFrame, type FrameScore } from "../src/lib/quant-core/wyckoffPro/eval/score";
import { PRO_PARAMS, WY_PRO_VERSION, wyckoffPro } from "../src/lib/quant-core/wyckoffPro/engine";
import type { Bar } from "../src/lib/quant-core/math";

const PREREG = "backend/src/market/wyckoff/WY-r1-prereg.md";
const OUT = path.resolve(__dirname, "../src/lib/quant-core/wyckoffPro/eval/wy-r1-result.json");
const SRC = ["src/lib/quant-core/wyckoffPro/engine.ts", "src/lib/quant-core/wyckoffPro/eval/score.ts", "scripts/wyckoff-wyr1.ts", "scripts/wyckoff-pro-eval.ts", "scripts/wyckoff-wp0-baseline.ts"];
const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DRY = args.includes("--dry");
const HIST = (opt("hist") ?? "").split(",").filter(Boolean);
const BASE = "https://gateway-production-1da0.up.railway.app";
const sh = (c: string) => execSync(c, { encoding: "utf8" }).trim();

// ── Hằng số đặt trước (phải khớp tệp đặt trước) ──
export const WYR1 = {
  cut: "2026-12-03", // nến cuối dùng (= asOf của bộ nhãn)
  oosFrom: { D: "2024-01-01", W: "2022-01-01" },
  horizon: { D: 20, W: 4 }, // ≈ 20 phiên
  placeboPerSignal: 20,
  boot: 10000,
  seed: 20261204,
  minSignals: 30,
  minDates: 15,
  placeboEdge: 0.01,
  alpha: 0.05,
  costRoundTrip: 0.003, // chỉ báo cáo
} as const;

const norm = (f: string) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
export const cfgHash = () => createHash("sha256").update(JSON.stringify({ WY_PRO_VERSION, PRO_PARAMS, WYR1 })).digest("hex");
export const srcHash = () => createHash("sha256").update(SRC.map((f) => `${f}\n${norm(f)}`).join("\n")).digest("hex");
const goldHash = (g: WyGoldSet) => createHash("sha256").update(JSON.stringify(g.symbols)).digest("hex");

const G1 = gold1 as unknown as WyGoldSet, G2 = gold2 as unknown as WyGoldSet;
for (const g of [G1, G2]) if (g.status !== "approved" || goldHash(g) !== g.sha256) throw new Error(`Bộ nhãn ${g.version} chưa khoá hoặc sai mã băm`);

function guard() {
  const commit = sh(`git log -1 --format=%H -- ${PREREG}`);
  if (!commit) throw new Error("Tệp đặt trước chưa được commit.");
  if (sh(`git status --porcelain -- ${PREREG} ${SRC.join(" ")}`)) throw new Error("Tệp đặt trước hoặc mã nguồn có sửa chưa commit.");
  const text = norm(PREREG);
  for (const g of [G1, G2]) if (!text.includes(g.sha256!)) throw new Error(`Mã băm nhãn ${g.version} không có trong tệp đặt trước.`);
  if (!text.includes(cfgHash())) throw new Error("Mã băm cấu hình không khớp tệp đặt trước.");
  if (!text.includes(srcHash())) throw new Error("Mã băm mã nguồn không khớp tệp đặt trước.");
  return commit;
}

async function history(symbol: string, tf: "D" | "W"): Promise<Bar[]> {
  let j: { rows: (string | number)[][] } | null = null;
  for (const d of HIST) { const f = path.join(d, `${symbol}_${tf}.json`); if (fs.existsSync(f)) { j = JSON.parse(fs.readFileSync(f, "utf8")); break; } }
  if (!j) { const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${symbol}&tf=${tf}`); if (!r.ok) throw new Error(`${symbol} ${tf}: HTTP ${r.status}`); j = await r.json(); }
  return j!.rows.map((x) => ({ date: x[0] as string, open: x[1] as number, high: x[2] as number, low: x[3] as number, close: x[4] as number, volume: x[5] as number }))
    .filter((b) => b.date <= WYR1.cut);
}

// ── (b) tín hiệu Phase D, tiến theo từng nến ──
export interface Signal { symbol: string; tf: "D" | "W"; side: "long" | "short"; date: string; excess: number }
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function indexCloseAt(idx: Bar[]) {
  const ds = idx.map((b) => b.date);
  return (d: string) => { let lo = 0, hi = ds.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (ds[m] <= d) { k = m; lo = m + 1; } else hi = m - 1; } return k < 0 ? null : idx[k].close; };
}
const excessAt = (bars: Bar[], t: number, H: number, ix: (d: string) => number | null) => {
  const a = ix(bars[t].date), b = ix(bars[t + H].date);
  if (a == null || b == null) return null;
  return bars[t + H].close / bars[t].close - 1 - (b / a - 1);
};

export function phaseDSignals(symbol: string, bars: Bar[], tf: "D" | "W", from: string, until: string, ix: (d: string) => number | null) {
  const H = WYR1.horizon[tf];
  const out: Signal[] = [];
  const seen = new Set<string>();
  const eligible: number[] = [];
  for (let t = 0; t + H < bars.length; t++) {
    const d = bars[t].date;
    if (d < from || d > until) continue;
    eligible.push(t);
    const r = wyckoffPro(bars.slice(Math.max(0, t - 749), t + 1), tf);
    const c = r.current;
    if (!c || c.phase !== "D" || !c.side) continue;
    const want = c.side === "long" ? ["SOS", "LPS"] : ["SOW", "LPSY"];
    if (!c.events.some((e) => want.includes(e.type) && e.confirmedDate <= d)) continue;
    const key = `${c.side}|${c.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const x = excessAt(bars, t, H, ix);
    if (x != null) out.push({ symbol, tf, side: c.side, date: d, excess: x });
  }
  return { signals: out, eligible };
}

export function testSide(sig: Signal[], placebo: number[], tf: "D" | "W") {
  const sgn = (s: Signal) => (s.side === "long" ? s.excess : -s.excess);
  const byDate = new Map<string, number[]>();
  for (const s of sig) byDate.set(s.date, [...(byDate.get(s.date) ?? []), sgn(s)]);
  const clusters = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v.reduce((x, y) => x + y, 0) / v.length);
  const n = clusters.length;
  const mean = n ? clusters.reduce((x, y) => x + y, 0) / n : NaN;
  const L = Math.max(2, Math.ceil(Math.cbrt(n)));
  const rand = rng(WYR1.seed + (tf === "D" ? 1 : 2) + (sig[0]?.side === "short" ? 10 : 0));
  let le0 = 0;
  for (let b = 0; b < WYR1.boot && n; b++) {
    let sum = 0, k = 0;
    while (k < n) { const s0 = Math.floor(rand() * n); for (let j = 0; j < L && k < n; j++, k++) sum += clusters[(s0 + j) % n]; }
    if (sum / n <= 0) le0++;
  }
  const p = n ? (1 + le0) / (WYR1.boot + 1) : 1;
  const plMean = placebo.length ? placebo.reduce((x, y) => x + y, 0) / placebo.length : NaN;
  const vsPlacebo = mean - plMean;
  const enough = sig.length >= WYR1.minSignals && n >= WYR1.minDates;
  const pass = enough && mean > 0 && p < WYR1.alpha && vsPlacebo >= WYR1.placeboEdge;
  return { signals: sig.length, dates: n, block: L, meanExcess: mean, meanNetOfCost: mean - WYR1.costRoundTrip, p, placeboMean: plMean, vsPlacebo, enough, pass };
}

// ── (a) cổng mô tả ──
type Pooled = ReturnType<typeof poolScores>;
export function gateA(pro: Pooled, v2: Pooled) {
  const v = (x: number | null | undefined) => x ?? NaN;
  const rows = [
    { id: "W1", rule: "≥ v2 + 0,15", value: v(pro.phaseAcc), need: v(v2.phaseAcc) + 0.15, pass: v(pro.phaseAcc) >= v(v2.phaseAcc) + 0.15 - 1e-9 },
    { id: "W3", rule: "≤ 0,05 và ≤ ½ v2", value: v(pro.staleRange), need: Math.min(0.05, v(v2.staleRange) / 2), pass: v(pro.staleRange) <= Math.min(0.05, v(v2.staleRange) / 2) + 1e-9 },
    { id: "W2", rule: "≤ v2", value: v(pro.falseActive), need: v(v2.falseActive), pass: v(pro.falseActive) <= v(v2.falseActive) + 1e-9 },
    { id: "W6", rule: "≥ v2 + 0,10", value: v(pro.eventF1), need: v(v2.eventF1) + 0.1, pass: v(pro.eventF1) >= v(v2.eventF1) + 0.1 - 1e-9 },
    { id: "W7", rule: "≤ 0,01", value: v(pro.repaint), need: 0.01, pass: v(pro.repaint) <= 0.01 + 1e-9 },
    { id: "W4a", rule: "≥ 0,75 và ≥ v2 + 0,15", value: v(pro.sideCommitted), need: Math.max(0.75, v(v2.sideCommitted) + 0.15), pass: v(pro.sideCommitted) >= Math.max(0.75, v(v2.sideCommitted) + 0.15) - 1e-9 },
    { id: "W4b", rule: "≥ 0,40", value: v(pro.sideCoverage), need: 0.4, pass: v(pro.sideCoverage) >= 0.4 - 1e-9 },
  ];
  return { rows, pass: rows.every((r) => r.pass) };
}

async function main() {
  if (args.includes("--hashes")) { console.log(`cfg ${cfgHash()}
src ${srcHash()}
${G1.version} ${G1.sha256}
${G2.version} ${G2.sha256}`); return; }
  process.env.WY_PRO_EVAL_IMPORT = "1";
  process.env.WY_WP0_IMPORT = "1";
  const { walkPro } = await import("./wyckoff-pro-eval");
  const { walk: walkV2 } = await import("./wyckoff-wp0-baseline");
  const preregCommit = DRY ? null : guard();
  const t0 = Date.now();
  const sets = DRY ? [{ stage: 1, g: G1 }] : [{ stage: 1, g: G1 }, { stage: 2, g: G2 }];
  const idx = { D: await history("VNINDEX", "D"), W: await history("VNINDEX", "W") };
  const ix = { D: indexCloseAt(idx.D), W: indexCloseAt(idx.W) };
  type Row = { stage: number; symbol: string; tf: "D" | "W"; engine: "pro" | "v2"; sample: "oos" | "in"; conf: "all" | "mh"; score: FrameScore };
  const rows: Row[] = [];
  const sig: Signal[] = [];
  const placebo: Record<string, number[]> = { "D|long": [], "D|short": [], "W|long": [], "W|short": [] };
  const rand = rng(WYR1.seed);
  for (const { stage, g } of sets) for (const s of g.symbols) for (const tf of ["D", "W"] as const) {
    const bars = await history(s.symbol, tf);
    const dates = bars.map((b) => b.date);
    const f = s.frames[tf];
    const fMH: GoldFrame = { ...f, structures: f.structures.filter((x) => x.confidence !== "low") };
    const next = dates.find((d) => d > f.inSampleUntil) ?? "9999-12-31";
    const until = DRY ? f.inSampleUntil : WYR1.cut;
    const pro = walkPro(bars, f.from, until, tf, {});
    const v2 = walkV2(bars.filter((b) => b.date <= until), f.from, tf, "v2", s.symbol === "VNINDEX");
    for (const [engine, pred] of [["pro", pro], ["v2", v2]] as const) {
      const sc = (gf: GoldFrame) => (DRY ? scoreFrame(gf, pred, dates, { until: f.inSampleUntil, bars }) : scoreFrame(gf, pred, dates, { from: next, bars }));
      rows.push({ stage, symbol: s.symbol, tf, engine, sample: DRY ? "in" : "oos", conf: "all", score: sc(f) });
      rows.push({ stage, symbol: s.symbol, tf, engine, sample: DRY ? "in" : "oos", conf: "mh", score: sc(fMH) });
      if (stage === 2) rows.push({ stage, symbol: s.symbol, tf, engine, sample: "in", conf: "all", score: scoreFrame(f, pred, dates, { until: f.inSampleUntil, bars }) });
    }
    if (s.symbol !== "VNINDEX") {
      const from = DRY ? f.from : WYR1.oosFrom[tf];
      const r = phaseDSignals(s.symbol, bars, tf, from, until, ix[tf]);
      sig.push(...r.signals);
      for (const x of r.signals) for (let k = 0; k < WYR1.placeboPerSignal; k++) {
        const t = r.eligible[Math.floor(rand() * r.eligible.length)];
        const e = excessAt(bars, t, WYR1.horizon[tf], ix[tf]);
        if (e != null) placebo[`${tf}|${x.side}`].push(x.side === "long" ? e : -e);
      }
    }
    console.log(`${s.symbol} ${tf} xong (${Math.round((Date.now() - t0) / 1000)} giây)`);
  }
  const pool = (p: (r: Row) => boolean) => poolScores(rows.filter(p).map((r) => r.score));
  const samp = DRY ? "in" : "oos";
  const A: Record<string, ReturnType<typeof gateA>> = {};
  const desc: Record<string, Pooled> = {};
  for (const tf of ["D", "W"] as const) {
    const pro = pool((r) => r.tf === tf && r.engine === "pro" && r.sample === samp && r.conf === "all");
    const v2 = pool((r) => r.tf === tf && r.engine === "v2" && r.sample === samp && r.conf === "all");
    A[tf] = gateA(pro, v2);
    desc[`pro|${tf}|${samp}|all`] = pro; desc[`v2|${tf}|${samp}|all`] = v2;
    for (const e of ["pro", "v2"] as const) {
      desc[`${e}|${tf}|${samp}|vừa+cao`] = pool((r) => r.tf === tf && r.engine === e && r.sample === samp && r.conf === "mh");
      for (const st of DRY ? [1] : [1, 2]) desc[`${e}|${tf}|${samp}|gđ${st}`] = pool((r) => r.tf === tf && r.engine === e && r.sample === samp && r.conf === "all" && r.stage === st);
      if (!DRY) desc[`${e}|${tf}|trong mẫu|gđ2`] = pool((r) => r.tf === tf && r.engine === e && r.sample === "in" && r.stage === 2);
    }
  }
  const B: Record<string, ReturnType<typeof testSide>> = {};
  for (const tf of ["D", "W"] as const) for (const side of ["long", "short"] as const) {
    const xs = sig.filter((s) => s.tf === tf && s.side === side);
    B[`${tf}|${side}`] = testSide(xs, placebo[`${tf}|${side}`], tf);
  }
  if (DRY) {
    console.log("THỬ ỐNG (giai đoạn 1, trong mẫu) — không phải kết quả WY-r1.");
    console.table(Object.fromEntries(Object.entries(A).map(([k, v]) => [k, Object.fromEntries(v.rows.map((r) => [r.id, Math.round(r.value * 1000) / 1000]))])));
    console.table(Object.fromEntries(Object.entries(B).map(([k, v]) => [k, { signals: v.signals, dates: v.dates }])));
    console.log(`Thời gian ${Math.round((Date.now() - t0) / 1000)} giây`);
    return;
  }
  const aPass = A.D.pass && A.W.pass;
  const bLong = B["D|long"].pass && B["W|long"].pass;
  const bShort = B["D|short"].pass && B["W|short"].pass;
  const report = {
    version: "WY-r1", runAt: new Date().toISOString(), preregCommit, cfgHash: cfgHash(), srcHash: srcHash(),
    gold: [G1, G2].map((g) => ({ version: g.version, sha256: g.sha256 })), engine: WY_PRO_VERSION, constants: WYR1,
    gateA: { D: A.D, W: A.W, pass: aPass }, gateB: { tests: B, longPass: bLong, shortPass: bShort },
    descriptive: desc, signals: sig,
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
  for (const tf of ["D", "W"] as const) { console.log(`CỔNG (a) · ${tf} · ${A[tf].pass ? "ĐẠT" : "KHÔNG ĐẠT"}`); console.table(A[tf].rows); }
  console.log("CỔNG (b)"); console.table(B);
  console.log(`(a) ${aPass ? "ĐẠT" : "KHÔNG ĐẠT"} · (b) mua ${bLong ? "ĐẠT" : "KHÔNG ĐẠT"} · bán ${bShort ? "ĐẠT" : "KHÔNG ĐẠT"} · ${Math.round((Date.now() - t0) / 1000)} giây`);
}

main().catch((e) => { console.error(e); process.exit(1); });
