// Wyckoff Pro · WP1+ — chấm engine wy-pro trên bộ nhãn đã khoá, CHỈ PHẦN TRONG MẪU (tinh chỉnh tham số chỉ ở đây; ngoài mẫu dành cho WY-r1).
//   npx vite-node scripts/wyckoff-pro-eval.ts [--hist=thư_mục_lịch_sử] [--params='{"D":{...},"W":{...}}'] [--grid] [--quiet]
//   Cách chạy giống scripts/wyckoff-wp0-baseline.ts: tiến theo thời gian, bước 5 phiên (D) / 2 tuần (W), mỗi bước thấy ≤ 750 nến.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import gold from "../src/lib/quant-core/wyckoffPro/gold/wp0.gold.json";
import { EVENT_GROUP, type WyEventType, type WyGoldSet, type WyPhase } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { poolScores, scoreFrame, type PredEvent, type PredStep, type Prediction } from "../src/lib/quant-core/wyckoffPro/eval/score";
import { wyckoffPro, wyDWConfirm, type ProParams, type ProResult } from "../src/lib/quant-core/wyckoffPro/engine";
import type { Bar } from "../src/lib/quant-core/math";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const HIST = opt("hist");
const BASE = "https://gateway-production-1da0.up.railway.app";
const SERIES_LIMIT = 750;
const STEP = { D: 5, W: 2 } as const;
const g = gold as unknown as WyGoldSet;
if (g.status !== "approved" || createHash("sha256").update(JSON.stringify(g.symbols)).digest("hex") !== g.sha256) throw new Error("Bộ nhãn chưa khoá hoặc sai mã băm");

const GROUP: Record<string, string> = { ...EVENT_GROUP, "SOS-fail": "fail", "SOW-fail": "fail" } as Record<WyEventType | string, string>;

async function history(symbol: string, tf: "D" | "W"): Promise<Bar[]> {
  const j = HIST ? JSON.parse(fs.readFileSync(path.join(HIST, `${symbol}_${tf}.json`), "utf8"))
    : await (await fetch(`${BASE}/api/market/elliott/history?symbol=${symbol}&tf=${tf}`)).json();
  return j.rows.map((x: (string | number)[]) => ({ date: x[0] as string, open: x[1] as number, high: x[2] as number, low: x[3] as number, close: x[4] as number, volume: x[5] as number }));
}

export function stepOf(r: ProResult, date: string): PredStep {
  const c = r.current;
  if (!c) return { date, active: false, phase: null, side: null, range: null };
  const sideKnown = c.phase === "C" || c.phase === "D" || c.phase === "E";
  return { date, active: true, phase: c.phase as WyPhase, side: sideKnown ? c.side : null, range: { start: c.start, end: date, support: c.support, resistance: c.resistance } };
}

/** U4: kết quả khung Tuần chỉ từ nến tuần đã đóng (ngày nến ≤ ngày − 7). */
function weekAt(wBars: Bar[], date: string, params: Partial<ProParams>): ProResult | null {
  const lim = new Date(Date.parse(date) - 7 * 86400000).toISOString().slice(0, 10);
  let k = wBars.length;
  while (k > 0 && wBars[k - 1].date > lim) k--;
  return k > 30 ? wyckoffPro(wBars.slice(Math.max(0, k - SERIES_LIMIT), k), "W", params) : null;
}

export function walkPro(bars: Bar[], from: string, until: string, tf: "D" | "W", params: Partial<ProParams>, u4?: { wBars: Bar[]; wParams: Partial<ProParams> }): Prediction {
  const steps: PredStep[] = [];
  const evs = new Map<string, PredEvent>();
  let checked = 0, changed = 0;
  let prev: { start: string | null; keys: Set<string> } | null = null;
  for (let t = 0; t < bars.length; t++) {
    if (bars[t].date < from || bars[t].date > until || (t % STEP[tf] !== 0 && t !== bars.length - 1)) continue;
    const win = bars.slice(Math.max(0, t - SERIES_LIMIT + 1), t + 1);
    const r = wyckoffPro(win, tf, params);
    const st = stepOf(r, bars[t].date);
    if (u4 && st.side) st.side = wyDWConfirm(st.side, weekAt(u4.wBars, bars[t].date, u4.wParams));
    steps.push(st);
    const keys = new Set<string>();
    for (const s of r.structures) for (const e of s.events) {
      if (e.confirmedDate > bars[t].date) continue;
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

const cache = new Map<string, Bar[]>();
export async function evalParams(params: { D?: Partial<ProParams>; W?: Partial<ProParams>; u4?: boolean }, tfs: ("D" | "W")[] = ["D", "W"]) {
  const rows = [];
  for (const s of g.symbols) for (const tf of tfs) {
    const key = `${s.symbol}_${tf}`;
    if (!cache.has(key)) cache.set(key, await history(s.symbol, tf));
    const bars = cache.get(key)!;
    const f = s.frames[tf];
    let u4: { wBars: Bar[]; wParams: Partial<ProParams> } | undefined;
    if (params.u4 && tf === "D") {
      const wk = `${s.symbol}_W`;
      if (!cache.has(wk)) cache.set(wk, await history(s.symbol, "W"));
      u4 = { wBars: cache.get(wk)!, wParams: params.W ?? {} };
    }
    const pred = walkPro(bars, f.from, f.inSampleUntil, tf, params[tf] ?? {}, u4);
    rows.push({ symbol: s.symbol, tf, score: scoreFrame(f, pred, bars.map((b) => b.date), { until: f.inSampleUntil, bars }) });
  }
  return { rows, D: poolScores(rows.filter((r) => r.tf === "D").map((r) => r.score)), W: poolScores(rows.filter((r) => r.tf === "W").map((r) => r.score)) };
}

export const fmt = (x: ReturnType<typeof poolScores>) => ({ phaseAcc: x.phaseAcc, falseActive: x.falseActive, staleRange: x.staleRange, sideAcc: x.sideAcc, sideCommitted: x.sideCommitted, sideCoverage: x.sideCoverage, rangeIoU: x.rangeIoU, rangeIoUStep: x.rangeIoUStep, rangeIoUKnown: x.rangeIoUKnown, eventF1: x.eventF1, repaint: x.repaint });

/** Điểm gộp để so bộ tham số (chỉ trong mẫu): W1 + W4 + W5 + W6 − W2 − 2·W3. */
const objective = (x: ReturnType<typeof poolScores>) => (x.phaseAcc ?? 0) + (x.sideAcc ?? 0) + (x.rangeIoU ?? 0) + (x.eventF1 ?? 0) - (x.falseActive ?? 0) - 2 * (x.staleRange ?? 0);

async function main() {
  const gridArg = opt("grid");
  if (gridArg) {
    // --grid='{"D":{"minLegAtr":[4,6],"arMinShare":[0.15,0.25]}}' → mọi tổ hợp, mỗi khung riêng.
    const grid = JSON.parse(gridArg) as Record<"D" | "W", Record<string, number[]>>;
    for (const tf of Object.keys(grid) as ("D" | "W")[]) {
      let combos: Record<string, number>[] = [{}];
      for (const [k, vs] of Object.entries(grid[tf])) combos = combos.flatMap((c) => vs.map((v) => ({ ...c, [k]: v })));
      const res = [];
      for (const c of combos) { const r = await evalParams({ [tf]: c }, [tf]); res.push({ params: JSON.stringify(c), score: Math.round(objective(r[tf]) * 1000) / 1000, ...fmt(r[tf]) }); }
      res.sort((a, b) => b.score - a.score);
      console.log(`LƯỚI TRONG MẪU · ${tf}`);
      console.table(res.slice(0, 15));
    }
    return;
  }
  const base = JSON.parse(opt("params") ?? "{}");
  const r = await evalParams(base);
  console.log("TRONG MẪU · wy-pro", JSON.stringify(base));
  console.table({ "pro|D|in": fmt(r.D), "pro|W|in": fmt(r.W) });
  if (!args.includes("--quiet")) for (const x of r.rows) console.log(x.symbol, x.tf, JSON.stringify(fmt(x.score as never)));
}

if (!process.env.WY_PRO_EVAL_IMPORT) main().catch((e) => { console.error(e); process.exit(1); });
