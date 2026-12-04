// Wyckoff Pro · G3 (docs/wyckoff-pro/26): chấm engine trên bộ nhãn G4 GIAI ĐOẠN 1 + 2 (toàn bộ thời gian có nhãn) — KHÔNG đụng giai đoạn 3.
//   npx vite-node scripts/wyckoff-g3-eval.ts --hist=<thư mục gđ1>,<thư mục gđ2> [--params='{"D":{...},"W":{...}}'] [--ablate]
//   Thước đo W1–W7 (score.ts) + DW (tỉ lệ cấu trúc Ngày cùng phía Tuần cha) + mô tả: số cấu trúc / nhãn, tỉ lệ thất bại.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import g4a from "../src/lib/quant-core/wyckoffPro/gold/wp0.g4.gold.json";
import g4b from "../src/lib/quant-core/wyckoffPro/gold/wp0s2.g4.gold.json";
import type { WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { poolScores, scoreFrame, type FrameScore } from "../src/lib/quant-core/wyckoffPro/eval/score";
import { wyckoffPro, type ProContext, type ProParams, type ProResult } from "../src/lib/quant-core/wyckoffPro/engine";
import { closedWeeks, linkDayWeek, weekKey, weekSideFn } from "../src/lib/quant-core/wyckoffPro/dw";
import { EVENT_GROUP, type WyEventType } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import type { Bar } from "../src/lib/quant-core/math";
import type { PredEvent, PredStep, Prediction } from "../src/lib/quant-core/wyckoffPro/eval/score";

type Tf = "D" | "W";
export type Cfg = { D?: Partial<ProParams>; W?: Partial<ProParams> };
const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const HIST = (opt("hist") ?? "").split(",").filter(Boolean);
const SETS = [g4a, g4b] as unknown as WyGoldSet[];
for (const g of SETS) if (g.status !== "approved" || createHash("sha256").update(JSON.stringify(g.symbols)).digest("hex") !== g.sha256) throw new Error(`${g.version}: chưa khoá / sai mã băm`);
if (HIST.length !== SETS.length) throw new Error("--hist=<gđ1>,<gđ2>");
const SERIES_LIMIT = 750, STEP = { D: 5, W: 2 } as const;
const GROUP: Record<string, string> = { ...EVENT_GROUP, "SOS-fail": "fail", "SOW-fail": "fail" } as Record<WyEventType | string, string>;

/** Như stepOf (wyckoff-pro-eval): phía chỉ tính từ Phase C. */
function stepOf(r: ProResult, date: string): PredStep {
  const c = r.current;
  if (!c) return { date, active: false, phase: null, side: null, range: null };
  const sideKnown = c.phase === "C" || c.phase === "D" || c.phase === "E";
  return { date, active: true, phase: c.phase, side: sideKnown ? c.side : null, range: { start: c.start, end: date, support: c.support, resistance: c.resistance } };
}

const cache = new Map<string, Bar[]>();
function bars(dir: string, sym: string, tf: Tf, asOf: string): Bar[] {
  const key = `${dir}|${sym}|${tf}`;
  if (!cache.has(key)) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, `${sym}_${tf}.json`), "utf8"));
    cache.set(key, j.rows.filter((x: string[]) => x[0] <= asOf).map((x: (string | number)[]) => ({ date: x[0] as string, open: x[1] as number, high: x[2] as number, low: x[3] as number, close: x[4] as number, volume: x[5] as number })));
  }
  return cache.get(key)!;
}

/** Như walkPro (wyckoff-pro-eval) nhưng cho phép bối cảnh Tuần (G3d): phía Tuần từ một lượt chạy Tuần trên nến đã đóng. */
function walk(b: Bar[], from: string, until: string, tf: Tf, params: Partial<ProParams>, wk?: { bars: Bar[]; params: Partial<ProParams> }): Prediction {
  const steps: PredStep[] = [];
  const evs = new Map<string, PredEvent>();
  let checked = 0, changed = 0;
  let prev: { start: string | null; keys: Set<string> } | null = null;
  // T-008 #2: mỗi bước chỉ dùng ≤ 750 nến Tuần ĐÃ ĐÓNG trước tuần của bước (như chart), cache theo tuần.
  const wCache = new Map<string, { res: ProResult; bars: Bar[] }>();
  const weekCtx = (d: string) => {
    const key = weekKey(d);
    if (!wCache.has(key)) {
      let k = wk!.bars.length;
      while (k > 0 && weekKey(wk!.bars[k - 1].date) >= key) k--;
      const wb = wk!.bars.slice(Math.max(0, k - SERIES_LIMIT), k);
      wCache.set(key, { res: wyckoffPro(wb, "W", wk!.params), bars: wb });
    }
    return wCache.get(key)!;
  };
  for (let t = 0; t < b.length; t++) {
    if (b[t].date < from || b[t].date > until || (t % STEP[tf] !== 0 && t !== b.length - 1)) continue;
    const lo = Math.max(0, t - SERIES_LIMIT + 1);
    const win = b.slice(lo, t + 1);
    const wc = wk && params.g3Week ? weekCtx(b[t].date) : null;
    const ctx: ProContext = wc ? { weekSide: weekSideFn(wc.res, wc.bars, win) } : {};
    const r = wyckoffPro(win, tf, params, ctx);
    steps.push(stepOf(r, b[t].date));
    const keys = new Set<string>();
    for (const s of r.structures) for (const e of s.events) {
      if (e.confirmedDate > b[t].date) continue;
      const k = `${e.type}|${e.date}`;
      if (s === r.current) keys.add(k);
      if (!evs.has(k) && GROUP[e.type]) evs.set(k, { group: GROUP[e.type], date: e.date });
    }
    const start = r.current?.start ?? null;
    if (prev && start && prev.start === start) { checked += prev.keys.size; for (const k of prev.keys) if (!keys.has(k)) changed++; }
    prev = { start, keys };
  }
  return { steps, events: [...evs.values()], repaint: { checked, changed } };
}

export interface Row { symbol: string; tf: Tf; score: FrameScore; dwSame: number; dwOpp: number; nEng: number; nGold: number; nFail: number; w7c: number }

export function evalCfg(cfg: Cfg, tfs: Tf[] = ["D", "W"]): Row[] {
  const rows: Row[] = [];
  SETS.forEach((g, gi) => {
    for (const s of g.symbols) {
      // T-008 #2: bỏ nến Tuần dở dang cuối kỳ (asOf không phải thứ Sáu).
      const wAll = closedWeeks(bars(HIST[gi], s.symbol, "W", g.asOf), g.asOf), dAll = bars(HIST[gi], s.symbol, "D", g.asOf);
      for (const tf of tfs) {
        const f = s.frames[tf];
        const b = tf === "D" ? dAll : wAll;
        // Tuần cho bối cảnh: chỉ tuần đã đóng tính tới cuối dữ liệu; walk() dùng phía theo nến xác nhận nên vẫn nhân quả.
        const pred = walk(b, f.from, g.asOf, tf, cfg[tf] ?? {}, tf === "D" ? { bars: wAll, params: cfg.W ?? {} } : undefined);
        const score = scoreFrame(f, pred, b.map((x) => x.date), { until: g.asOf, bars: b });
        // Mô tả cấu trúc + DW: một lượt chạy trên toàn chuỗi.
        const wb = wAll;
        const wr = wyckoffPro(wb, "W", cfg.W ?? {});
        const full = tf === "D" ? wyckoffPro(b, "D", cfg.D ?? {}, cfg.D?.g3Week ? { weekSide: weekSideFn(wr, wb, b) } : {}) : wr;
        const inS = full.structures.filter((x) => x.start >= f.from);
        let dwSame = 0, dwOpp = 0;
        if (tf === "D") for (const l of linkDayWeek(full, wr, wb)) {
          const st = full.structures.find((x) => x.id === l.dayId)!;
          if (st.start < f.from) continue;
          if (l.relation === "same") dwSame++; else if (l.relation === "opposite") dwOpp++;
        }
        rows.push({ symbol: s.symbol, tf, score, dwSame, dwOpp, nEng: inS.length, nGold: f.structures.length, nFail: inS.filter((x) => x.status === "failed").length, w7c: pred.repaint?.checked ?? 0 });
      }
    }
  });
  return rows;
}

export function pooled(rows: Row[], tf: Tf, skip?: string) {
  const r = rows.filter((x) => x.tf === tf && x.symbol !== skip);
  const p = poolScores(r.map((x) => x.score), false); // T-008: so ngưỡng bằng số chưa làm tròn
  const Jraw = (p.phaseAcc ?? 0) + (p.eventF1 ?? 0) + 0.5 * ((p.sideCommitted ?? 0) + (p.sideCoverage ?? 0)) - (p.falseActive ?? 0) - 2 * (p.staleRange ?? 0);
  const same = r.reduce((a, x) => a + x.dwSame, 0), opp = r.reduce((a, x) => a + x.dwOpp, 0);
  const nEng = r.reduce((a, x) => a + x.nEng, 0), nGold = r.reduce((a, x) => a + x.nGold, 0), nFail = r.reduce((a, x) => a + x.nFail, 0);
  const DW = tf === "D" && same + opp ? same / (same + opp) : null;
  const J = Jraw + (DW != null ? 0.5 * DW : 0);
  const r3 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 1000) / 1000);
  return { J, W1: p.phaseAcc, W2: p.falseActive, W3: p.staleRange, W4a: p.sideCommitted, W4b: p.sideCoverage, W5k: p.rangeIoUKnown, W6: p.eventF1, W7: p.repaint, DW,
    w7KiemTra: r.reduce((a, x) => a + x.w7c, 0), dwPairs: same + opp, cấuTrúc: r3(nEng / nGold), thấtBại: r3(nFail / Math.max(1, nEng)) };
}

if (!process.env.WY_G3_IMPORT && !args.includes("--ablate")) {
  const cfg = JSON.parse(opt("params") ?? "{}") as Cfg;
  const t0 = Date.now();
  const rows = evalCfg(cfg);
  console.log("G3 · giai đoạn 1+2 ·", JSON.stringify(cfg), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.table({ D: pooled(rows, "D"), W: pooled(rows, "W") });
}

// ── --ablate: luật giữ / bỏ tệp 26 §2 (một lượt) ──
if (!process.env.WY_G3_IMPORT && args.includes("--ablate")) {
  const log: string[] = [];
  const out = (s: string) => { console.log(s); log.push(s); };
  const base = evalCfg({});
  const syms = [...new Set(base.map((r) => r.symbol))];
  const compare = (cand: Row[], tf: Tf) => {
    const b = pooled(base, tf), c = pooled(cand, tf);
    const loso = syms.map((s) => pooled(cand, tf, s).J - pooled(base, tf, s).J);
    const pos = loso.filter((x) => x > 0).length;
    const d = (k: "W1" | "W6" | "W4a" | "W4b") => (b[k] ?? 0) - (c[k] ?? 0);
    const worse = d("W1") > 0.02 || d("W6") > 0.02 || d("W4a") > 0.02 || d("W4b") > 0.02 || (c.W2 ?? 0) - (b.W2 ?? 0) > 0.02 || (c.W3 ?? 0) > 0 || (c.W7 ?? 0) > 0.01;
    const dJ = c.J - b.J; // chưa làm tròn (T-008)
    const R = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 1000) / 1000 : v]));
    return R({ dJ, loso: `${pos}/${syms.length}`, worse, keep: dJ >= 0.01 && pos >= Math.ceil(0.8 * syms.length) && !worse, ...c }) as { dJ: number; keep: boolean } & Record<string, unknown>;
  };
  for (const tf of ["D", "W"] as Tf[]) out(`NỀN ${tf}: ${JSON.stringify(pooled(base, tf))}`);
  const grid: { u: string; tfs: Tf[]; levels: [string, Partial<ProParams>][] }[] = [
    { u: "G3a", tfs: ["D", "W"], levels: [["bật", { g3NoFrag: 1 }]] },
    { u: "G3b", tfs: ["D", "W"], levels: [["sau C", { g3Jac: 1 }], ["cả B", { g3Jac: 2 }]] },
    { u: "G3c", tfs: ["D", "W"], levels: [[0, 2], [0.25, 1], [0.25, 2], [0.5, 1], [0.5, 2]].map(([a, c]) => [`atr${a}·x${c}`, { breakAtr: a, confirmBars: c }] as [string, Partial<ProParams>]) },
    { u: "G3d", tfs: ["D"], levels: [["1", { g3Week: 1 }], ["2", { g3Week: 2 }]] },
  ];
  const kept: Record<Tf, { u: string; label: string; p: Partial<ProParams> }[]> = { D: [], W: [] };
  for (const g of grid) for (const tf of g.tfs) {
    let best: { label: string; p: Partial<ProParams>; res: ReturnType<typeof compare> } | null = null;
    for (const [label, p] of g.levels) {
      const res = compare(evalCfg({ [tf]: p }, [tf]), tf);
      out(`${g.u} ${tf} ${label}: ${JSON.stringify(res)}`);
      if (!best || res.dJ > best.res.dJ) best = { label, p, res };
    }
    if (best?.res.keep) kept[tf].push({ u: g.u, label: best.label, p: best.p });
    out(`→ ${g.u} ${tf}: ${best?.res.keep ? `GIỮ (${best.label})` : "BỎ"}`);
  }
  const merge = (xs: { p: Partial<ProParams> }[]) => xs.reduce<Partial<ProParams>>((a, x) => ({ ...a, ...x.p }), {});
  const final: Cfg = {};
  for (const tf of ["D", "W"] as Tf[]) {
    let set = kept[tf];
    if (!set.length) { out(`TỔ HỢP ${tf}: không giữ hướng nào`); continue; }
    const all = evalCfg({ [tf]: merge(set) }, [tf]);
    out(`TỔ HỢP ${tf} [${set.map((x) => `${x.u}=${x.label}`).join(", ")}]: ${JSON.stringify(compare(all, tf))}`);
    if (set.length > 1) {
      const jAll = pooled(all, tf).J;
      set = set.filter((x) => {
        const drop = jAll - pooled(evalCfg({ [tf]: merge(set.filter((y) => y !== x)) }, [tf]), tf).J;
        out(`  bớt ${x.u}: J giảm ${Math.round(drop * 1000) / 1000} → ${drop >= 0.005 ? "giữ" : "bỏ"}`);
        return drop >= 0.005;
      });
    }
    final[tf] = merge(set);
  }
  const fin = evalCfg(final);
  out(`CUỐI ${JSON.stringify(final)}`);
  for (const tf of ["D", "W"] as Tf[]) out(`CUỐI ${tf}: ${JSON.stringify(compare(fin, tf))}`);
  fs.writeFileSync(opt("log") ?? "docs/wyckoff-pro/g3-log.txt", log.join("\n") + "\n");
}
