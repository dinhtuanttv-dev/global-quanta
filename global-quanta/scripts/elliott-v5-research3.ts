// Elliott Pro v5 — nghiên cứu MÔ TẢ, vòng 3 (24/12/2026): rà soát điểm mạnh của Elliott Pro v3 (beta) và kiểm ngược khi tích hợp vào v5.
// CHỈ dữ liệu TRƯỚC 2025-01-01 (giai đoạn khoá theo CLAUDE.md). Không đổi engine, không đổi tham số; chỉ ĐO.
//   A  = cây v3.1 (buildWaveTree, confirmedOnly như sổ thật) + vòng đời kịch bản ew-scn-1.0  (= Elliott Pro v3 beta)
//   B  = cây v4.2 (buildTreeV42, engine đang hiển thị)       + CÙNG vòng đời ew-scn-1.0          (= phương án tích hợp v5)
//   AB = kịch bản của A tại bước có kịch bản B CÙNG HƯỚNG đang mở (đồng thuận hai engine)
// Walk-forward: mỗi STEP phiên dựng cây chỉ trên nến ≤ t; kịch bản ghi sổ lần đầu thấy, vòng đời chỉ tính trên nến SAU ngày ghi.
// Chuẩn: (1) ngẫu nhiên "người đánh bạc phá sản" (randomWalkHitProb, như EP2/EP5); (2) GIẢ: cùng hình học (tỉ lệ MT1 / vô hiệu so với
//   giá kích hoạt, cùng hướng) đặt ở ngày ngẫu nhiên của CÙNG mã -> khử trôi giá + hình học. Cụm theo mã×năm cho t bền.
// Chạy: npx vite-node scripts/elliott-v5-research3.ts [thư mục lịch sử] > kết-quả.json
import os from "node:os";
import path from "node:path";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { buildTreeV42 } from "../src/lib/quant-core/elliott/v4/engineV42";
import { buildWaveTree, type WaveTree } from "../src/lib/quant-core/elliott/v3/waveTree";
import { scenariosFromTree, evaluateLifecycle, randomWalkHitProb, type EwScenario } from "../src/lib/quant-core/elliott/v3/scenarios";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const CUTOFF = "2025-01-01", START = "2016-01-01", SPLIT = "2020-01-01", STEP = 5, PLACEBO_K = 5;
const SYMBOLS = ["VNINDEX", "ACB", "BCM", "BID", "BVH", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG", "MBB", "MSN", "MWG", "PLX", "POW", "SAB", "SHB", "SSB", "SSI",
  "STB", "TCB", "TPB", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VRE"];
type C = { time: string; date: string; open: number; high: number; low: number; close: number; volume: number };
type Row = { eng: string; sym: string; template: string; level: number; dir: number; logged: string; trig: number | null; t1: number; inv: number;
  outcome: "hit" | "miss" | null; confirmedAnchors: boolean; agree?: boolean; agreePrimary?: boolean; im?: { trig: number; outcome: "hit" | "miss" } | null };
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

function outcomeOf(sc: EwScenario, c: C[], from: string) {
  const lc = evaluateLifecycle(sc, c as never, from);
  const types = lc.events.map((e) => e.type);
  const outcome = types.includes("target1") ? "hit" : (lc.triggerPrice != null && types.includes("invalidated")) ? "miss" : null;
  return { trig: lc.triggerPrice, outcome } as const;
}
/** Vào NGAY tại giá đóng cửa ngày ghi (bỏ bước chờ kích hoạt): đo riêng giá trị của "xác nhận bằng giá đóng cửa". */
function immediate(sc: EwScenario, c: C[], t: number) {
  const x = c[t].close, T = sc.targets[0].price, S = sc.invalidation.price, d = sc.dir;
  if (d * (T - x) <= 0 || d * (x - S) <= 0) return null;
  for (let i = t + 1; i < Math.min(c.length, t + 1 + sc.expiry.waitBars + sc.expiry.runBars); i++) {
    const adv = d > 0 ? c[i].low : c[i].high, fav = d > 0 ? c[i].high : c[i].low;
    if (d * (S - adv) >= 0) return { trig: x, outcome: "miss" as const };
    if (d * (fav - T) >= 0) return { trig: x, outcome: "hit" as const };
  }
  return null;
}

/** Thống kê: đạt / kỳ vọng ngẫu nhiên / z; t cụm theo mã×năm. */
function score(rows: Row[]) {
  const closed = rows.filter((r) => r.trig != null && r.outcome);
  let hits = 0, exp = 0, v = 0; const cl = new Map<string, number>();
  for (const r of closed) {
    const p = randomWalkHitProb(r.trig!, r.t1, r.inv), h = r.outcome === "hit" ? 1 : 0;
    hits += h; exp += p; v += p * (1 - p);
    const k = `${r.sym}|${r.logged.slice(0, 4)}`; cl.set(k, (cl.get(k) ?? 0) + h - p);
  }
  const g = [...cl.values()], m = g.reduce((a, b) => a + b, 0) / (g.length || 1);
  const sd = Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, g.length - 1));
  const n = closed.length;
  return { logged: rows.length, triggered: rows.filter((r) => r.trig != null).length, n, hitRate: n ? +(hits / n).toFixed(4) : null,
    expectedRate: n ? +(exp / n).toFixed(4) : null, z: v > 0 ? +((hits - exp) / Math.sqrt(v)).toFixed(2) : null,
    clusterT: g.length > 2 && sd > 0 ? +((m / (sd / Math.sqrt(g.length)))).toFixed(2) : null, clusters: g.length };
}

/** Hậu kiểm GIẢ: cùng tỉ lệ MT1/vô hiệu so với giá kích hoạt, cùng hướng, kích hoạt ngay tại giá đóng cửa ngày ngẫu nhiên cùng mã. */
function placebo(rows: Row[], bySym: Map<string, C[]>, r: () => number, runBars = 120) {
  let real = 0, n = 0, ph = 0, pn = 0;
  for (const x of rows) {
    if (x.trig == null || !x.outcome) continue;
    n++; if (x.outcome === "hit") real++;
    const c = bySym.get(x.sym)!; const lo = c.findIndex((b) => b.date >= START);
    const ft = x.t1 / x.trig, fi = x.inv / x.trig, d = x.dir;
    for (let k = 0; k < PLACEBO_K; k++) {
      const i0 = lo + Math.floor(r() * Math.max(1, c.length - runBars - 1 - lo)); const px = c[i0].close, T = px * ft, S = px * fi;
      for (let i = i0 + 1; i < Math.min(c.length, i0 + 1 + runBars); i++) {
        const adv = d > 0 ? c[i].low : c[i].high, fav = d > 0 ? c[i].high : c[i].low;
        if (d * (S - adv) >= 0) { pn++; break; }
        if (d * (fav - T) >= 0) { pn++; ph++; break; }
      }
    }
  }
  const p1 = n ? real / n : NaN, p0 = pn ? ph / pn : NaN, pp = (real + ph) / (n + pn);
  const z = n && pn ? (p1 - p0) / Math.sqrt(pp * (1 - pp) * (1 / n + 1 / pn)) : null;
  return { realHit: +p1.toFixed(4), placeboHit: +p0.toFixed(4), n, nPlacebo: pn, z: z == null ? null : +z.toFixed(2) };
}

function anchorsConfirmed(sc: EwScenario, t: WaveTree) {
  return sc.anchors.every((a) => t.pivots.find((p) => p.time === a.time)?.confirmed !== false);
}

async function main() {
  const hist = createElliottHistory({ dir });
  const rows: Row[] = []; const bySym = new Map<string, C[]>(); const errors: Record<string, string> = {};
  const stab: Record<string, { steps: number; covered: number; flips: number; ms: number }> = { A: { steps: 0, covered: 0, flips: 0, ms: 0 }, B: { steps: 0, covered: 0, flips: 0, ms: 0 } };
  for (const sym of SYMBOLS) {
    try {
      const res = await hist.get({ symbol: sym, tf: "D" });
      const c: C[] = res.rows.filter((x: [string]) => x[0] < CUTOFF).map((x: [string, number, number, number, number, number]) =>
        ({ date: x[0], time: x[0], open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
      if (c.length < 600) { errors[sym] = `chỉ ${c.length} phiên`; continue; }
      bySym.set(sym, c);
      const seen = { A: new Set<string>(), B: new Set<string>() }; const last = { A: 0, B: 0 };
      const openB: { dir: number; until: string }[] = []; let primB = 0;
      const i0 = Math.max(300, c.findIndex((b) => b.date >= START));
      for (let t = i0; t < c.length; t += STEP) {
        const win = c.slice(0, t + 1), asOf = c[t].time;
        for (const eng of ["A", "B"] as const) {
          const t0 = performance.now();
          const tree = eng === "A" ? buildWaveTree(win as never, { confirmedOnly: true }) : (buildTreeV42(win as never) as unknown as WaveTree | null);
          const scs = scenariosFromTree(tree, win as never, sym).filter((s) => s.role !== "alternate");
          stab[eng].ms += performance.now() - t0; stab[eng].steps++;
          if (scs.length) stab[eng].covered++;
          const prim = scs.find((s) => s.role === "primary")?.dir ?? 0;
          if (prim && last[eng] && prim !== last[eng]) stab[eng].flips++;
          if (prim) last[eng] = prim;
          if (eng === "B") primB = prim;
          for (const sc of scs) {
            // A: chỉ kịch bản không "tạm" như sổ thật; B: pivot v4 có thể thiếu ci -> giữ, đánh dấu neo đã xác nhận hay chưa.
            if (eng === "A" && sc.provisional) continue;
            const key = `${sc.template}|${sc.level}|${sc.anchors.map((a) => a.time).join(",")}`;
            if (seen[eng].has(key)) continue; seen[eng].add(key);
            const { trig, outcome } = outcomeOf(sc, c, asOf);
            const row: Row = { eng, sym, template: sc.template, level: sc.level, dir: sc.dir, logged: asOf, trig, t1: sc.targets[0].price, inv: sc.invalidation.price,
              outcome, confirmedAnchors: tree ? anchorsConfirmed(sc, tree) : false };
            if (eng === "B") openB.push({ dir: sc.dir, until: c[Math.min(c.length - 1, t + 60)].time });
            if (eng === "A") { row.agree = openB.some((o) => o.dir === sc.dir && o.until >= asOf); row.agreePrimary = primB === sc.dir; }
            row.im = immediate(sc, c, t);
            rows.push(row);
          }
        }
      }
      console.error(`${sym}: ${rows.length}`);
    } catch (e) { errors[sym] = (e as Error).message; }
  }
  const r = rng(20261224);
  const sel = (f: (x: Row) => boolean) => rows.filter(f);
  const block = (f: (x: Row) => boolean) => {
    const all = sel(f);
    const byT: Record<string, unknown> = {};
    for (const tp of ["wave3", "wave5", "waveC", "triangleThrust", "afterImpulse", "afterCorrection"]) byT[tp] = score(all.filter((x) => x.template === tp));
    return { all: score(all), dev2016_2019: score(all.filter((x) => x.logged < SPLIT)), y2020_2024: score(all.filter((x) => x.logged >= SPLIT)),
      byTemplate: byT, placebo: placebo(all, bySym, r) };
  };
  const block0 = (all: Row[]) => ({ all: score(all), dev2016_2019: score(all.filter((x) => x.logged < SPLIT)), y2020_2024: score(all.filter((x) => x.logged >= SPLIT)), placebo: placebo(all, bySym, r) });
  const out = {
    measuredAt: "2026-12-24", cutoff: CUTOFF, start: START, step: STEP, symbols: bySym.size, errors,
    A_v3: block((x) => x.eng === "A"),
    B_v42: block((x) => x.eng === "B"),
    B_v42_confirmedAnchors: block((x) => x.eng === "B" && x.confirmedAnchors),
    AB_agree: block((x) => x.eng === "A" && !!x.agree),
    A_disagree: block((x) => x.eng === "A" && !x.agree),
    A_agreePrimaryB: block((x) => x.eng === "A" && !!x.agreePrimary),
    A_againstPrimaryB: block((x) => x.eng === "A" && !x.agreePrimary),
    A_immediate_noTrigger: block0(rows.filter((x) => x.eng === "A" && x.im).map((x) => ({ ...x, trig: x.im!.trig, outcome: x.im!.outcome }))),
    B_immediate_noTrigger: block0(rows.filter((x) => x.eng === "B" && x.im).map((x) => ({ ...x, trig: x.im!.trig, outcome: x.im!.outcome }))),
    stability: Object.fromEntries(Object.entries(stab).map(([k, s]) => [k, { steps: s.steps, coverage: +(s.covered / s.steps).toFixed(3),
      flipsPer100Steps: +((100 * s.flips) / s.steps).toFixed(2), msPerBuild: +(s.ms / s.steps).toFixed(1) }])),
  };
  console.log(JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
