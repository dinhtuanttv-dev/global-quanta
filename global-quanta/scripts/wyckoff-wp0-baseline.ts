// Wyckoff Pro · WP0 — đo HIỆN TRẠNG engine Wyckoff (v2 mặc định, v3 thử nghiệm) trên bộ nhãn chuẩn (docs/wyckoff-pro/02 §4).
//   Chạy: npx vite-node scripts/wyckoff-wp0-baseline.ts [gatewayBaseUrl]
//   Engine chạy TIẾN THEO THỜI GIAN: mỗi bước (D: 5 phiên, W: 2 tuần) chỉ thấy tối đa 750 nến gần nhất (= TA_SERIES_LIMIT của chart).
//   Bộ nhãn còn là BẢN NHÁP -> kết quả chỉ để kiểm đường ống, KHÔNG dùng kết luận. Bản đã duyệt phải khớp mã băm.
//   Kết quả: src/lib/quant-core/wyckoffPro/eval/wp0-baseline.json
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import gold from "../src/lib/quant-core/wyckoffPro/gold/wp0.gold.json";
import type { WyGoldSet, WyPhase, WySide } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { poolScores, scoreFrame, type FrameScore, type PredEvent, type PredStep, type Prediction } from "../src/lib/quant-core/wyckoffPro/eval/score";
import { wyckoffFor } from "../src/lib/quant-core";
import type { Bar } from "../src/lib/quant-core/math";
import type { WyckoffResult } from "../src/lib/ta-command-center/detectors/wyckoffDetector";

const BASE = process.argv[2] ?? "https://gateway-production-1da0.up.railway.app";
const OUT = path.resolve(__dirname, "../src/lib/quant-core/wyckoffPro/eval/wp0-baseline.json");
const SERIES_LIMIT = 750;
const STEP = { D: 5, W: 2 } as const;
const g = gold as unknown as WyGoldSet;
const goldHash = createHash("sha256").update(JSON.stringify(g.symbols)).digest("hex");
if (g.status === "approved" && goldHash !== g.sha256) throw new Error("Nhãn chuẩn không khớp mã băm đã khoá");

/** Tên sự kiện của engine v2/v3 -> nhóm chấm (EVENT_GROUP của bộ nhãn). */
const GROUP: Record<string, string | null> = {
  PS: "prelim", PSY: "prelim", SC: "climax", BC: "climax", AR: "AR", ST: "ST", UTA: "ST",
  Spring: "C", UT: "C", UTAD: "C", Test: "test", SOS: "breakout", SOW: "breakout", E: "breakout", SOW_B: "minorBreak",
  LPS: "LPS", LPSY: "LPS", BUA: "LPS", FAIL: "fail", PENDING: null,
};
const LONG = new Set(["accumulation", "spring", "test", "markup"]);
const SHORT = new Set(["distribution", "decline"]);

async function history(symbol: string, tf: "D" | "W"): Promise<Bar[]> {
  const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${symbol}&tf=${tf}`);
  if (!r.ok) throw new Error(`${symbol} ${tf}: HTTP ${r.status}`);
  const j = await r.json();
  return j.rows.map((x: (string | number)[]) => ({ date: x[0] as string, open: x[1] as number, high: x[2] as number, low: x[3] as number, close: x[4] as number, volume: x[5] as number }));
}

export function stepOf(r: WyckoffResult, date: string): PredStep {
  const active = (r.status ?? "active") === "active" && r.phase !== "undetermined";
  const seg = r.phases?.find((s) => s.current);
  const phase = (active ? (seg?.phase ?? r.wyckoffPhase ?? null) : null) as WyPhase | null;
  const side: WySide = !active ? null : LONG.has(r.phase) ? "long" : SHORT.has(r.phase) ? "short" : null;
  const range = active && r.rangeStartDate && r.rangeLow != null && r.rangeHigh != null
    ? { start: r.rangeStartDate, end: r.rangeEndDate ?? date, support: r.rangeLow, resistance: r.rangeHigh } : null;
  return { date, active, phase, side, range };
}

export function walk(bars: Bar[], from: string, tf: "D" | "W", engine: "v2" | "v3", isIndex: boolean): Prediction {
  const steps: PredStep[] = [];
  const evs = new Map<string, PredEvent>();
  let checked = 0, changed = 0;
  let prev: { start: string | null; keys: Set<string> } | null = null;
  for (let t = 0; t < bars.length; t++) {
    if (bars[t].date < from || (t % STEP[tf] !== 0 && t !== bars.length - 1)) continue;
    const win = bars.slice(Math.max(0, t - SERIES_LIMIT + 1), t + 1);
    const r = wyckoffFor(win, engine, tf, isIndex, null);
    steps.push(stepOf(r, bars[t].date));
    const keys = new Set<string>();
    for (const e of r.events) {
      const grp = GROUP[e.event];
      if (!grp || !e.confirmedDate || e.confirmedDate > bars[t].date) continue;
      const k = `${e.event}|${e.date}`;
      keys.add(k);
      if (!evs.has(k)) evs.set(k, { group: grp, date: e.date });
    }
    // Vẽ lại: cùng range, sự kiện đã xác nhận ở bước trước biến mất ở bước này.
    if (prev && prev.start === r.rangeStartDate) { checked += prev.keys.size; for (const k of prev.keys) if (!keys.has(k)) changed++; }
    prev = { start: r.rangeStartDate, keys };
  }
  return { steps, events: [...evs.values()], repaint: { checked, changed } };
}

async function main() {
  const t0 = Date.now();
  const rows: { symbol: string; tf: "D" | "W"; engine: "v2" | "v3"; sample: "in" | "out"; score: FrameScore }[] = [];
  for (const s of g.symbols) {
    for (const tf of ["D", "W"] as const) {
      const bars = await history(s.symbol, tf);
      const f = s.frames[tf];
      const dates = bars.map((b) => b.date);
      for (const engine of ["v2", "v3"] as const) {
        const pred = walk(bars, f.from, tf, engine, s.symbol === "VNINDEX");
        rows.push({ symbol: s.symbol, tf, engine, sample: "in", score: scoreFrame(f, pred, dates, { until: f.inSampleUntil, bars }) });
        const next = dates.find((d) => d > f.inSampleUntil) ?? "9999-12-31";
        rows.push({ symbol: s.symbol, tf, engine, sample: "out", score: scoreFrame(f, pred, dates, { from: next, bars }) });
      }
      console.log(`${s.symbol} ${tf} xong (${Math.round((Date.now() - t0) / 1000)} giây)`);
    }
  }
  const pooled: Record<string, ReturnType<typeof poolScores>> = {};
  for (const engine of ["v2", "v3"]) for (const tf of ["D", "W"]) for (const sample of ["in", "out", "all"]) {
    const xs = rows.filter((r) => r.engine === engine && r.tf === tf && (sample === "all" || r.sample === sample)).map((r) => r.score);
    pooled[`${engine}|${tf}|${sample}`] = poolScores(xs);
  }
  const report = {
    version: "WP0-baseline-1", generatedAt: new Date().toISOString(), gold: { version: g.version, status: g.status, sha256: goldHash, stage: g.stage },
    method: { seriesLimit: SERIES_LIMIT, step: STEP, note: g.status === "draft" ? "BẢN NHÁP — chỉ kiểm đường ống, không dùng kết luận." : "Bộ nhãn đã duyệt." },
    pooled, rows,
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
  console.table(Object.fromEntries(Object.entries(pooled).map(([k, v]) => [k, { phaseAcc: v.phaseAcc, falseActive: v.falseActive, staleRange: v.staleRange, sideAcc: v.sideAcc, sideCommitted: v.sideCommitted, sideCoverage: v.sideCoverage, rangeIoU: v.rangeIoU, rangeIoUStep: v.rangeIoUStep, rangeIoUKnown: v.rangeIoUKnown, eventF1: v.eventF1, repaint: v.repaint }])));
  console.log(`Đã ghi ${path.relative(process.cwd(), OUT)} · ${Math.round((Date.now() - t0) / 1000)} giây`);
}

if (!process.env.WY_WP0_IMPORT) main().catch((e) => { console.error(e); process.exit(1); });
