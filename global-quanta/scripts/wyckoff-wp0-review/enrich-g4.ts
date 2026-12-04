// Wyckoff Pro · G4 (docs/wyckoff-pro/20) — BỔ SUNG bộ nhãn chuẩn: PS/PSY, Creek/ICE, JAC/ICE-break, Test, LPS/LPSY
//   + liên hệ Ngày ↔ Tuần (mỗi cấu trúc Ngày ghi cấu trúc Tuần chứa nó và pha Tuần lúc đó).
//   Quy tắc R8–R13 dưới đây được phép NHÌN CẢ KẾT CỤC (nhãn, không phải engine) và cố ý KHÁC cách dò nhân quả của engine / G2.
//   Đầu vào: gold/wp0.gold.json (ai-3) + gold/wp0s2.gold.json (s2-ai-1) — KHÔNG sửa (WY-r1 vẫn chạy lại được).
//   Đầu ra: gold/wp0.g4.gold.json + gold/wp0s2.g4.gold.json (tệp MỚI, trường `previous` = bản gốc).
//   Giai đoạn 3 (docs/wyckoff-pro/24): --set=s3 → gold/wp0s3.gold.json → gold/wp0s3.g4.gold.json (mặc định chỉ chạy giai đoạn 1–2 như cũ).
//   npx vite-node scripts/wyckoff-wp0-review/enrich-g4.ts [histDir] [--set=s3] [--write [--lock]] [--log=tệp]
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { goldViolations, phaseAt, sideOf, WY_PHASES, type GoldEvent, type GoldFrame, type GoldStructure, type WyGoldSet, type WyPhase } from "../../src/lib/quant-core/wyckoffPro/eval/gold";

type Row = [string, number, number, number, number, number];
const args = process.argv.slice(2);
const HIST = args.find((a) => !a.startsWith("--"));
const BASE = "https://gateway-production-1da0.up.railway.app";
const GOLD_DIR = path.resolve(__dirname, "../../src/lib/quant-core/wyckoffPro/gold");
const ALL_SETS = [
  { key: "s1", src: "wp0.gold.json", out: "wp0.g4.gold.json", version: "wp0-gold-ai-4" },
  { key: "s2", src: "wp0s2.gold.json", out: "wp0s2.g4.gold.json", version: "wp0s2-gold-ai-2" },
  { key: "s3", src: "wp0s3.gold.json", out: "wp0s3.g4.gold.json", version: "wp0s3-gold-ai-2" },
];
const SET_ARG = args.find((a) => a.startsWith("--set="))?.slice(6).split(",");
const SETS = ALL_SETS.filter((S) => (SET_ARG ? SET_ARG.includes(S.key) : S.key !== "s3"));
export const G4_RULES = {
  /** Zigzag phụ (nhìn cả kết cục): đảo chiều ≥ k × ATR14. */
  minorK: { D: 1.5, W: 1.5 },
  /** R8: PS/PSY trong tối đa … nến trước SC/BC, KL ≥ psVol × trung vị 50 nến. */
  psLookback: { D: 30, W: 15 }, psVol: 1.5,
  /** R10: JAC/ICE-break KL ≥ … × trung vị 50 nến. */
  jacVol: 1.2,
  /** R11: Test trong … nến sau Spring/Shakeout/UTAD. */
  testBars: { D: 15, W: 6 },
  /** R12: LPS/LPSY trong … nến sau SOS/SOW. */
  lpsBars: { D: 30, W: 12 },
} as const;
const LOG: string[] = [];
const BC_EVENTS = new Set<string>(["ST", "ST-B", "UA", "UT", "Spring", "Shakeout", "UTAD", "Spring-fail", "UT-fail"]);

async function rows(sym: string, tf: "D" | "W"): Promise<Row[]> {
  if (HIST) return JSON.parse(fs.readFileSync(path.join(HIST, `${sym}_${tf}.json`), "utf8")).rows;
  const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${sym}&tf=${tf}`);
  if (!r.ok) throw new Error(`${sym} ${tf}: HTTP ${r.status}`);
  return (await r.json()).rows;
}

interface Piv { kind: "H" | "L"; i: number; price: number }
function atr14(r: Row[]): number[] {
  const out: number[] = []; let a = 0;
  for (let i = 0; i < r.length; i++) {
    const tr = i ? Math.max(r[i][2] - r[i][3], Math.abs(r[i][2] - r[i - 1][4]), Math.abs(r[i][3] - r[i - 1][4])) : r[i][2] - r[i][3];
    a = i < 14 ? (a * i + tr) / (i + 1) : (a * 13 + tr) / 14; out.push(a || 1e-9);
  }
  return out;
}
/** Zigzag đảo chiều k × ATR (dùng cho nhãn — được nhìn cả kết cục, không cần nhân quả). */
function zigzag(r: Row[], k: number): Piv[] {
  const atr = atr14(r); const out: Piv[] = [];
  let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < r.length; i++) {
    if (r[i][2] >= r[hi][2]) hi = i;
    if (r[i][3] <= r[lo][3]) lo = i;
    if (dir >= 0 && r[hi][2] - r[i][3] >= k * atr[hi] && hi < i) { out.push({ kind: "H", i: hi, price: r[hi][2] }); dir = -1; lo = i; for (let j = hi; j <= i; j++) if (r[j][3] <= r[lo][3]) lo = j; }
    else if (dir <= 0 && r[i][2] - r[lo][3] >= k * atr[lo] && lo < i) { out.push({ kind: "L", i: lo, price: r[lo][3] }); dir = 1; hi = i; for (let j = lo; j <= i; j++) if (r[j][2] >= r[hi][2]) hi = j; }
  }
  return out;
}
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** Thứ Hai của tuần chứa ngày d (khoá tuần — nến Tuần mang ngày phiên cuối tuần, nến Ngày mang ngày phiên). */
export function weekKey(d: string): string {
  const t = new Date(`${d}T00:00:00Z`); const wd = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - wd); return t.toISOString().slice(0, 10);
}

function enrichFrame(sym: string, r: Row[], f: GoldFrame): GoldFrame {
  const tf = f.tf;
  const idx = new Map(r.map((x, i) => [x[0], i]));
  const iOf = (d: string) => idx.get(d) ?? r.findIndex((x) => x[0] >= d);
  const piv = zigzag(r, G4_RULES.minorK[tf]);
  const vMed = (i: number) => median(r.slice(Math.max(0, i - 50), i).map((x) => x[5]));
  const vAt = (i: number) => Math.max(...r.slice(Math.max(0, i - 1), i + 2).map((x) => x[5]));
  const ss = [...f.structures].sort((a, b) => (a.start < b.start ? -1 : 1)).map((s) => JSON.parse(JSON.stringify(s)) as GoldStructure);
  ss.forEach((s, k) => {
    const tag = `${sym} ${tf} ${s.id}`;
    const side = sideOf(s.kind);
    const has = (t: string) => s.events.some((e) => e.type === t);
    const ev = (t: string) => s.events.find((e) => e.type === t);
    const add = (e: GoldEvent, why: string) => { s.events.push(e); s.events.sort((a, b) => (a.date < b.date ? -1 : 1)); LOG.push(`${tag}: +${e.type} ${e.date} ${e.price} (${why})`); };
    const h = s.resistance - s.support;
    const endI = s.end ? iOf(s.end) : r.length - 1;
    const prevEnd = k > 0 ? ss[k - 1].end ?? ss[k - 1].start : null;
    // R8 · PS (trước SC, chỉ tích luỹ / chưa rõ phía) / PSY (trước BC, chỉ phân phối / chưa rõ phía).
    for (const [cl, ps, pk] of [["SC", "PS", "L"], ["BC", "PSY", "H"]] as const) {
      const c = ev(cl);
      if (!c || has(ps) || (ps === "PS" && side === "short") || (ps === "PSY" && side === "long")) continue;
      const ci = iOf(c.date);
      const lo = Math.max(0, ci - G4_RULES.psLookback[tf]);
      const cands = piv.filter((p) => p.kind === pk && p.i >= lo && p.i <= ci - 3 && r[p.i][0] >= f.from && (!prevEnd || r[p.i][0] > prevEnd)
        && vAt(p.i) >= G4_RULES.psVol * vMed(p.i) && (pk === "L" ? p.price > c.price : p.price < c.price));
      const p = cands[cands.length - 1];
      if (!p) continue;
      const d = r[p.i][0];
      if (d < s.start) { s.start = d; s.phases[0].from = d; }
      add({ type: ps, date: d, price: p.price }, `R8 KL ${(vAt(p.i) / vMed(p.i)).toFixed(1)}× trung vị`);
    }
    // R9 · Creek (tích luỹ) / ICE (phân phối): trung vị ≤ 3 đỉnh (đáy) phụ cuối cùng TRONG range ở Phase B–C, nửa trên (dưới) range.
    const bFrom = s.phases.find((p) => p.phase === "B")?.from;
    const dFrom = s.phases.find((p) => p.phase === "D")?.from ?? s.end ?? r[r.length - 1][0];
    if (bFrom && side) {
      const inBC = piv.filter((p) => r[p.i][0] >= bFrom && r[p.i][0] < dFrom);
      if (side === "long" && s.creek == null) {
        const hs = inBC.filter((p) => p.kind === "H" && p.price < s.resistance && p.price > s.support + 0.5 * h).slice(-3);
        if (hs.length >= 2) { s.creek = +median(hs.map((p) => p.price)).toFixed(4); LOG.push(`${tag}: creek ${s.creek} (R9, ${hs.length} đỉnh)`); }
      }
      if (side === "short" && s.ice == null) {
        const ls = inBC.filter((p) => p.kind === "L" && p.price > s.support && p.price < s.support + 0.5 * h).slice(-3);
        if (ls.length >= 2) { s.ice = +median(ls.map((p) => p.price)).toFixed(4); LOG.push(`${tag}: ice ${s.ice} (R9, ${ls.length} đáy)`); }
      }
    }
    // R10 · JAC (đóng cửa cắt lên creek, trong range, trước SOS) / ICE-break (cắt xuống ice, trước SOW). Phase D bắt đầu từ đó.
    for (const [lvl, brk, out, up] of [[s.creek, "JAC", "SOS", true], [s.ice, "ICE-break", "SOW", false]] as const) {
      if (lvl == null || has(brk)) continue;
      const o = ev(out);
      if (!o) continue;
      const cFrom = s.phases.find((p) => p.phase === "C")?.from ?? bFrom;
      if (!cFrom) continue;
      const i0 = iOf(cFrom) + 1, i1 = iOf(o.date);
      for (let i = Math.max(1, i0); i < i1; i++) {
        const cl = r[i][4], pc = r[i - 1][4];
        const cross = up ? cl > lvl && pc <= lvl && cl <= s.resistance : cl < lvl && pc >= lvl && cl >= s.support;
        if (!cross || r[i][5] < G4_RULES.jacVol * vMed(i)) continue;
        const d = r[i][0];
        // JAC kết thúc Phase B/C: sau nó không còn sự kiện của B/C (ST, ST-B, UA, UT, Spring, Shakeout, UTAD) — nếu còn, đây là cú cắt giữa range.
        if (s.events.some((x) => x.date >= d && BC_EVENTS.has(x.type))) continue;
        const prevPh = [...s.phases].filter((p) => p.from < d && p.phase !== "D" && p.phase !== "E").pop();
        if (!prevPh) break;
        const D = s.phases.find((p) => p.phase === "D");
        if (D) { if (d < D.from) D.from = d; } else { s.phases.push({ phase: "D", from: d }); s.phases.sort((a, b) => WY_PHASES.indexOf(a.phase) - WY_PHASES.indexOf(b.phase)); }
        add({ type: brk, date: d, price: up ? r[i][2] : r[i][3] }, `R10 đóng cửa ${up ? "trên creek" : "dưới ice"} ${lvl}, KL ${(r[i][5] / vMed(i)).toFixed(1)}×; Phase D từ ${s.phases.find((p) => p.phase === "D")!.from}`);
        break;
      }
    }
    // R11 · Test: đáy (đỉnh) phụ đầu tiên sau Spring/Shakeout (UTAD), không vượt cực trị C, KL thấp hơn nến C.
    for (const [c, pk] of [["Spring", "L"], ["Shakeout", "L"], ["UTAD", "H"]] as const) {
      const e = ev(c);
      if (!e) continue;
      const ei = iOf(e.date);
      if (s.events.some((x) => x.type === "Test" && x.date > e.date)) continue;
      const p = piv.find((q) => q.kind === pk && q.i > ei && q.i <= ei + G4_RULES.testBars[tf] && q.i <= endI && (pk === "L" ? q.price > e.price : q.price < e.price) && r[q.i][5] < r[ei][5]);
      if (!p) continue;
      const ph = phaseAt(s, r[p.i][0]);
      if (ph !== "C" && ph !== "D") continue;
      add({ type: "Test", date: r[p.i][0], price: p.price }, `R11 sau ${c} ${e.date}, KL thấp hơn`);
    }
    // R12 · LPS (sau SOS, đáy phụ ở nửa trên range) / LPSY (sau SOW, đỉnh phụ ở nửa dưới range) — khi nhãn chưa có.
    for (const [o, l, pk] of [["SOS", "LPS", "L"], ["SOW", "LPSY", "H"]] as const) {
      const e = ev(o);
      if (!e || s.events.some((x) => (x.type === l || x.type === "BU") && x.date > e.date)) continue;
      const ei = iOf(e.date);
      const p = piv.find((q) => q.kind === pk && q.i > ei && q.i <= Math.min(endI, ei + G4_RULES.lpsBars[tf]) && (pk === "L" ? q.price >= s.support + 0.5 * h : q.price <= s.support + 0.5 * h));
      if (!p) continue;
      const ph = phaseAt(s, r[p.i][0]);
      if (ph !== "D" && ph !== "E") continue;
      add({ type: l, date: r[p.i][0], price: p.price }, `R12 ${pk === "L" ? "đáy" : "đỉnh"} phụ đầu tiên sau ${o}`);
    }
  });
  return { ...f, structures: ss };
}

/** R13 · Ngày ↔ Tuần: cấu trúc Tuần chứa tuần bắt đầu của cấu trúc Ngày + pha Tuần tại tuần đó. */
function linkDW(d: GoldFrame, w: GoldFrame, asOf: string) {
  for (const s of d.structures) {
    const wk = weekKey(s.start);
    const p = w.structures.find((x) => weekKey(x.start) <= wk && wk <= weekKey(x.end ?? asOf));
    let ph: WyPhase | null = null;
    if (p) for (const m of p.phases) if (weekKey(m.from) <= wk) ph = m.phase;
    s.parentW = p && ph ? { id: p.id, kind: p.kind, phase: ph } : null;
  }
}

async function main() {
  const stats: Record<string, number> = {};
  for (const S of SETS) {
    const prev = JSON.parse(fs.readFileSync(path.join(GOLD_DIR, S.src), "utf8")) as WyGoldSet;
    let bad = 0;
    const symbols = [];
    for (const sy of prev.symbols) {
      const frames = {} as { D: GoldFrame; W: GoldFrame };
      for (const tf of ["D", "W"] as const) {
        const r = (await rows(sy.symbol, tf)).filter((x) => x[0] <= prev.asOf);
        frames[tf] = enrichFrame(sy.symbol, r, sy.frames[tf]);
        const v = goldViolations(frames[tf]);
        if (v.length) { bad += v.length; console.log(`${sy.symbol} ${tf} VI PHẠM:\n  ${v.join("\n  ")}`); }
      }
      linkDW(frames.D, frames.W, prev.asOf);
      symbols.push({ symbol: sy.symbol, frames });
    }
    for (const sy of symbols) for (const tf of ["D", "W"] as const) for (const s of sy.frames[tf].structures) for (const e of s.events) stats[`${tf} ${e.type}`] = (stats[`${tf} ${e.type}`] ?? 0) + 1;
    const set: WyGoldSet = {
      ...prev, version: S.version, status: "draft", approvedBy: null, approvedAt: null, sha256: null,
      rubric: `${prev.rubric} + bổ sung G4 quy tắc R8–R13 docs/wyckoff-pro/20_G4_NHAN_BO_SUNG.md`,
      previous: { version: prev.version, sha256: prev.sha256, approvedAt: prev.approvedAt }, symbols,
    };
    if (args.includes("--write")) {
      if (bad) throw new Error(`${S.out}: ${bad} vi phạm — không ghi.`);
      if (args.includes("--lock")) {
        set.status = "approved";
        set.approvedBy = "AI (Claude) — quy tắc R8–R13 nhìn cả kết cục + kiểm mẫu, người dùng cho phép 04/12/2026 (docs/wyckoff-pro/20)";
        set.approvedAt = new Date().toISOString().slice(0, 10);
        set.sha256 = createHash("sha256").update(JSON.stringify(JSON.parse(JSON.stringify(symbols)))).digest("hex");
      }
      fs.writeFileSync(path.join(GOLD_DIR, S.out), JSON.stringify(set, null, 1) + "\n");
      console.log(`Đã ghi ${S.out}${set.sha256 ? ` sha ${set.sha256}` : ""}`);
    }
  }
  console.log("Sự kiện sau G4:", Object.entries(stats).sort().map(([k, v]) => `${k} ${v}`).join(" · "));
  console.log(`Thay đổi: ${LOG.length}`);
  const lg = args.find((a) => a.startsWith("--log="));
  if (lg) fs.writeFileSync(lg.slice(6), LOG.join("\n") + "\n");
}

main().catch((e) => { console.error(e); process.exit(1); });
