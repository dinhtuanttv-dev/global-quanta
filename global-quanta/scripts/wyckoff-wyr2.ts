// Wyckoff Pro · kiểm cuối WY-r2 trên GIAI ĐOẠN 3 (tệp 25 §3 bước 5), chạy MỘT lần theo backend/src/market/wyckoff/WY-r2-prereg.md.
//   Từ chối chạy nếu:
//     - tệp đặt trước chưa commit, hoặc tệp đặt trước / bất kỳ tệp mã nguồn nào engine dùng có sửa chưa commit;
//     - mã băm cấu hình / mã nguồn / dữ liệu / nhãn khác tệp đặt trước;
//     - đã có dấu "đã bắt đầu" (tạo độc quyền, dùng chung mọi worktree, nằm cạnh thư mục dữ liệu) hoặc đã có tệp kết quả.
//   Chạy:      npx vite-node scripts/wyckoff-wyr2.ts --hist=<thư mục giá giai đoạn 3>
//   Mã băm:    ... --hashes [--hist=...]  → in mã băm để ghi vào tệp đặt trước (không chạy engine).
//   Thử ống:   ... --dry                  → không chạy engine và không chấm giai đoạn 3 (chỉ đọc metadata nhãn của nó):
//                                           chạy trên giai đoạn 1 (tập chỉnh, wp0.g4), trong mẫu, giá cắt tại mốc trong mẫu,
//                                           chỉ in thước đo cổng (a) và SỐ tín hiệu (không in lợi suất).
//   Kết quả:   src/lib/quant-core/wyckoffPro/eval/wy-r2-result.json (ghi độc quyền) + bảng in ra màn hình.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import s3gold from "../src/lib/quant-core/wyckoffPro/gold/wp0s3.gold.json";
import s3g4 from "../src/lib/quant-core/wyckoffPro/gold/wp0s3.g4.gold.json";
import s1g4 from "../src/lib/quant-core/wyckoffPro/gold/wp0.g4.gold.json";
import type { GoldFrame, WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import { poolScores, scoreFrame, type FrameScore } from "../src/lib/quant-core/wyckoffPro/eval/score";
import { PRO_PARAMS, PRO_PARAMS_V11, WY_PRO_V11_VERSION, WY_PRO_VERSION, wyckoffPro, type ProContext, type ProResult } from "../src/lib/quant-core/wyckoffPro/engine";
import { closedWeeks, linkDayWeek, weekKey, weekSideFn } from "../src/lib/quant-core/wyckoffPro/dw";
import { SERIES_LIMIT, walk } from "./wyckoff-walk-g3";
import type { Bar } from "../src/lib/quant-core/math";

type Tf = "D" | "W";
const ROOT = path.resolve(__dirname, "..");
const PREREG = "backend/src/market/wyckoff/WY-r2-prereg.md";
const OUT = path.join(ROOT, "src/lib/quant-core/wyckoffPro/eval/wy-r2-result.json");
const ENTRY = ["scripts/wyckoff-wyr2.ts", "scripts/wyckoff-wp0-baseline.ts"];
const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DRY = args.includes("--dry");
const HIST = opt("hist") ?? "";
const BASE = "https://gateway-production-1da0.up.railway.app";
const sh = (c: string) => execSync(c, { encoding: "utf8", cwd: ROOT }).trim();

// ── Hằng số đặt trước (phải khớp tệp đặt trước; nằm trong mã băm cấu hình) ──
export const WYR2 = {
  cut: "2026-12-04", // = asOf bộ nhãn giai đoạn 3 (thứ Sáu → nến Tuần cuối đã đóng)
  gold: {
    original: { version: "wp0s3-gold-ai-1", sha256: "29406f3d94e04be0eac88953e50117296c06f4a3831ca98517f97d878551c477" },
    scored: { version: "wp0s3-gold-ai-2", sha256: "8f1a7450a3f8e37dcb369560b9033f686f0cab7ca35f9a2c3fc7739add02b050" },
  },
  // Cổng (a) QUYẾT ĐỊNH: toàn bộ thời gian có nhãn. Tách theo thời gian chỉ MÔ TẢ.
  timeSplitFrom: { D: "2024-01-01", W: "2022-01-01" },
  // Cổng (b): tín hiệu trong cửa sổ nhãn (frames[tf].from → cut). Kỳ hạn tính bằng NẾN quan sát được.
  horizon: { D: 20, W: 4 },
  placeboPerSignal: 20,
  boot: 10000,
  seed: 20261216,
  minSignals: 30,
  minDates: 15,
  placeboEdge: 0.01,
  alpha: 0.05,
  eps: 1e-9, // dung sai số thực khi so ngưỡng (như WY-r1)
  costRoundTrip: 0.003, // chỉ báo cáo
} as const;

const norm = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
/** Bao đóng import khi chạy (không tính `import type`), tính từ các tệp vào — để không sót tệp nào ảnh hưởng kết quả. */
export function srcFiles(): string[] {
  const seen = new Set<string>();
  const visit = (abs: string) => {
    if (seen.has(abs)) return;
    seen.add(abs);
    if (!/\.(ts|tsx|js|mjs)$/.test(abs)) return;
    const s = fs.readFileSync(abs, "utf8");
    for (const m of s.matchAll(/^\s*(import|export)\s[^;]*?from\s+"(\.[^"]+)"/gm)) {
      if (/^\s*(import|export)\s+type\s/.test(m[0])) continue;
      const p = path.resolve(path.dirname(abs), m[2]);
      const hit = [p, `${p}.ts`, `${p}.tsx`, `${p}.js`, `${p}/index.ts`].find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      if (!hit) throw new Error(`Không tìm thấy import ${m[2]} trong ${abs}`);
      visit(hit);
    }
  };
  for (const e of ENTRY) visit(path.join(ROOT, e));
  return [...seen].map((f) => path.relative(ROOT, f).replace(/\\/g, "/")).sort();
}
export const cfgHash = () => createHash("sha256").update(JSON.stringify({ WY_PRO_VERSION, WY_PRO_V11_VERSION, PRO_PARAMS, PRO_PARAMS_V11, WYR2 })).digest("hex");
export const srcHash = (files = srcFiles()) => createHash("sha256").update(files.map((f) => `${f}\n${norm(f)}`).join("\n")).digest("hex");
const goldHash = (g: WyGoldSet) => createHash("sha256").update(JSON.stringify(g.symbols)).digest("hex");

const GOLD = s3gold as unknown as WyGoldSet, G4 = s3g4 as unknown as WyGoldSet, DRYSET = s1g4 as unknown as WyGoldSet;
for (const g of [GOLD, G4, DRYSET]) if (g.status !== "approved" || goldHash(g) !== g.sha256) throw new Error(`Bộ nhãn ${g.version} chưa khoá hoặc sai mã băm`);
const SYMS = [...G4.symbols.map((s) => s.symbol), "VNINDEX"];

// ── Dữ liệu: đọc MỘT lần, kiểm tính hợp lệ, băm chính các hàng đưa vào engine ──
type Series = Map<string, Bar[]>;
function validate(key: string, bars: Bar[]) {
  if (!bars.length) throw new Error(`${key}: rỗng`);
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) throw new Error(`${key}: ngày sai ${b.date}`);
    if (i && b.date <= bars[i - 1].date) throw new Error(`${key}: ngày không tăng nghiêm ngặt tại ${b.date}`);
    for (const k of ["open", "high", "low", "close"] as const) if (typeof b[k] !== "number" || !Number.isFinite(b[k]) || b[k] <= 0) throw new Error(`${key}: ${k} không hợp lệ tại ${b.date}`);
    if (typeof b.volume !== "number" || !Number.isFinite(b.volume) || b.volume < 0) throw new Error(`${key}: volume không hợp lệ tại ${b.date}`);
    if (b.high < Math.max(b.open, b.close) - 1e-9 || b.low > Math.min(b.open, b.close) + 1e-9) throw new Error(`${key}: OHLC mâu thuẫn tại ${b.date}`);
  }
  if (key.endsWith("_W")) { const ks = bars.map((b) => weekKey(b.date)); if (new Set(ks).size !== ks.length) throw new Error(`${key}: trùng tuần`); }
}
const toBars = (rows: (string | number)[][], cut: string): Bar[] =>
  rows.map((x) => ({ date: x[0] as string, open: x[1] as number, high: x[2] as number, low: x[3] as number, close: x[4] as number, volume: x[5] as number })).filter((b) => b.date <= cut);
function loadAll(dir: string, syms: string[], cut: string): Series {
  const m: Series = new Map();
  for (const s of syms) for (const tf of ["D", "W"] as const) {
    const key = `${s}_${tf}`;
    const bars = toBars(JSON.parse(fs.readFileSync(path.join(dir, `${key}.json`), "utf8")).rows, cut);
    validate(key, bars);
    m.set(key, bars);
  }
  return m;
}
async function fetchAll(syms: string[], cut: string): Promise<Series> {
  const m: Series = new Map();
  for (const s of syms) for (const tf of ["D", "W"] as const) {
    const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${s}&tf=${tf}`);
    if (!r.ok) throw new Error(`${s} ${tf}: HTTP ${r.status}`);
    const bars = toBars((await r.json()).rows, cut);
    validate(`${s}_${tf}`, bars);
    m.set(`${s}_${tf}`, bars);
  }
  return m;
}
export function dataHash(m: Series) {
  const h = createHash("sha256");
  for (const key of [...m.keys()].sort()) h.update(`${key}\n${JSON.stringify(m.get(key)!.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]))}\n`);
  return h.digest("hex");
}

/** Mã băm trong tệp đặt trước được đọc THEO TÊN TRƯỜNG (dòng `- <tên>: \`<hex>\``), không chỉ "có xuất hiện". */
function preregField(text: string, name: string) {
  const m = text.match(new RegExp("^\\s*- " + name + ": `([0-9a-f]{64})`", "m"));
  if (!m) throw new Error(`Tệp đặt trước thiếu trường ${name}.`);
  return m[1];
}
function guard(files: string[], data: Series) {
  const commit = sh(`git log -1 --format=%H -- ${PREREG}`);
  if (!commit) throw new Error("Tệp đặt trước chưa được commit.");
  if (sh(`git status --porcelain -- ${PREREG} ${files.join(" ")}`)) throw new Error("Tệp đặt trước hoặc mã nguồn / nhãn có sửa chưa commit.");
  if (fs.existsSync(OUT)) throw new Error(`Đã có ${OUT}: WY-r2 chỉ chạy MỘT lần.`);
  // Vai trò nhãn: đúng phiên bản, đúng mã băm, hai bộ khác nhau, cùng 20 mã, cùng asOf.
  if (GOLD.version !== WYR2.gold.original.version || GOLD.sha256 !== WYR2.gold.original.sha256) throw new Error("Bộ nhãn gốc không đúng.");
  if (G4.version !== WYR2.gold.scored.version || G4.sha256 !== WYR2.gold.scored.sha256) throw new Error("Bộ nhãn chấm (G4) không đúng.");
  if (GOLD.sha256 === G4.sha256) throw new Error("Hai bộ nhãn trùng mã băm.");
  const a = GOLD.symbols.map((s) => s.symbol).join(","), b = G4.symbols.map((s) => s.symbol).join(",");
  if (a !== b || G4.symbols.length !== 20 || GOLD.asOf !== WYR2.cut || G4.asOf !== WYR2.cut) throw new Error("Danh sách mã / asOf của hai bộ nhãn không khớp.");
  const text = norm(PREREG);
  if (preregField(text, "nhãn gốc") !== WYR2.gold.original.sha256) throw new Error("Trường 'nhãn gốc' khác.");
  if (preregField(text, "nhãn chấm") !== WYR2.gold.scored.sha256) throw new Error("Trường 'nhãn chấm' khác.");
  if (preregField(text, "cấu hình") !== cfgHash()) throw new Error("Mã băm cấu hình không khớp tệp đặt trước.");
  if (preregField(text, "mã nguồn") !== srcHash(files)) throw new Error("Mã băm mã nguồn không khớp tệp đặt trước.");
  if (preregField(text, "dữ liệu") !== dataHash(data)) throw new Error("Mã băm dữ liệu không khớp tệp đặt trước.");
  return commit;
}

// ── Bối cảnh Tuần cho 1.1 khung Ngày: ≤ 750 tuần ĐÃ ĐÓNG trước tuần của nến (giống walk) ──
function weekCtxFn(wBars: Bar[]) {
  const cache = new Map<string, { res: ProResult; bars: Bar[] }>();
  return (d: string) => {
    const key = weekKey(d);
    if (!cache.has(key)) {
      let k = wBars.length;
      while (k > 0 && weekKey(wBars[k - 1].date) >= key) k--;
      const wb = wBars.slice(Math.max(0, k - SERIES_LIMIT), k);
      cache.set(key, { res: wyckoffPro(wb, "W", PRO_PARAMS_V11.W), bars: wb });
    }
    return cache.get(key)!;
  };
}
/** Engine 1.1 tại một nến: Ngày có bối cảnh Tuần, Tuần = 1.0. */
function pro11At(win: Bar[], tf: Tf, wk: ReturnType<typeof weekCtxFn> | null): ProResult {
  if (tf === "W") return wyckoffPro(win, "W", PRO_PARAMS_V11.W);
  const wc = wk!(win[win.length - 1].date);
  const ctx: ProContext = { weekSide: weekSideFn(wc.res, wc.bars, win) };
  return wyckoffPro(win, "D", PRO_PARAMS_V11.D, ctx);
}

// ── (b) tín hiệu Phase D, tiến theo từng nến ──
export interface Signal { symbol: string; tf: Tf; side: "long" | "short"; date: string; excess: number; placebo: number }
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** VN-Index: giá đóng cửa khung NGÀY đúng ngày nến (cả khi tín hiệu ở khung Tuần) — không lấy "gần nhất ≤ ngày". */
const indexClose = (idxD: Bar[]) => { const m = new Map(idxD.map((b) => [b.date, b.close])); return (d: string) => m.get(d) ?? null; };
const excessAt = (bars: Bar[], t: number, H: number, ix: (d: string) => number | null) => {
  const a = ix(bars[t].date), b = ix(bars[t + H].date);
  if (a == null || b == null) return null;
  return bars[t + H].close / bars[t].close - 1 - (b / a - 1);
};
export function phaseDSignals(symbol: string, bars: Bar[], tf: Tf, from: string, until: string, ix: (d: string) => number | null, wk: ReturnType<typeof weekCtxFn> | null, rand: () => number) {
  const H = WYR2.horizon[tf];
  const raw: Omit<Signal, "placebo">[] = [];
  const seen = new Set<string>();
  const pool: { t: number; e: number }[] = []; // nến đủ điều kiện có lợi suất tính được (nguồn placebo)
  let dropped = 0;
  for (let t = 0; t + H < bars.length; t++) {
    const d = bars[t].date;
    if (d < from || d > until || bars[t + H].date > until) continue;
    const e = excessAt(bars, t, H, ix);
    if (e != null) pool.push({ t, e });
    const r = pro11At(bars.slice(Math.max(0, t - SERIES_LIMIT + 1), t + 1), tf, wk);
    const c = r.current;
    if (!c || c.phase !== "D" || !c.side) continue;
    const want = c.side === "long" ? ["SOS", "LPS"] : ["SOW", "LPSY"];
    if (!c.events.some((ev) => want.includes(ev.type) && ev.confirmedDate <= d)) continue;
    const key = `${c.side}|${c.start}`;
    if (seen.has(key)) continue; // "lần đầu" = lần đầu TRONG CỬA SỔ
    seen.add(key);
    if (e == null) { dropped++; continue; }
    raw.push({ symbol, tf, side: c.side, date: d, excess: e });
  }
  // Placebo: đúng 20 nến / tín hiệu, lấy có hoàn lại từ pool; đổi dấu với phía bán; lấy trung bình theo tín hiệu.
  const signals: Signal[] = raw.map((s) => {
    let sum = 0;
    for (let k = 0; k < WYR2.placeboPerSignal; k++) { const e = pool[Math.floor(rand() * pool.length)].e; sum += s.side === "long" ? e : -e; }
    return { ...s, placebo: sum / WYR2.placeboPerSignal };
  });
  return { signals, dropped, poolSize: pool.length };
}
/** Gom cụm theo ngày tín hiệu (tín hiệu VÀ placebo cùng trọng số), circular block bootstrap trên chuỗi ngày có tín hiệu. */
export function testSide(sig: Signal[], tf: Tf, side: "long" | "short") {
  const sgn = (s: Signal) => (s.side === "long" ? s.excess : -s.excess);
  const byDate = new Map<string, { x: number[]; p: number[] }>();
  for (const s of sig) { const o = byDate.get(s.date) ?? { x: [], p: [] }; o.x.push(sgn(s)); o.p.push(s.placebo); byDate.set(s.date, o); }
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const days = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const clusters = days.map(([, v]) => avg(v.x));
  const plClusters = days.map(([, v]) => avg(v.p));
  const n = clusters.length;
  const mean = n ? avg(clusters) : NaN;
  const plMean = n ? avg(plClusters) : NaN;
  const L = Math.max(2, Math.ceil(Math.cbrt(n)));
  const rand = rng(WYR2.seed + (tf === "D" ? 1 : 2) + (side === "short" ? 10 : 0));
  let le0 = 0;
  for (let b = 0; b < WYR2.boot && n; b++) {
    let sum = 0, k = 0;
    while (k < n) { const s0 = Math.floor(rand() * n); for (let j = 0; j < L && k < n; j++, k++) sum += clusters[(s0 + j) % n]; }
    if (sum / n <= 0) le0++;
  }
  const p = n ? (1 + le0) / (WYR2.boot + 1) : 1;
  const vsPlacebo = mean - plMean;
  const enough = sig.length >= WYR2.minSignals && n >= WYR2.minDates;
  const pass = enough && mean > 0 && p < WYR2.alpha && vsPlacebo >= WYR2.placeboEdge - WYR2.eps;
  return { signals: sig.length, dates: n, block: L, meanExcess: mean, meanNetOfCost: mean - WYR2.costRoundTrip, p, placeboMean: plMean, vsPlacebo, enough, pass };
}

// ── (a) cổng mô tả: ngưỡng GIỐNG HỆT WY-r1 §3 (tệp 08); số không làm tròn ở bất kỳ bước nào; dung sai 1e-9 như WY-r1 ──
type Pooled = ReturnType<typeof poolScores>;
export function gateA(pro: Pooled, v2: Pooled) {
  const v = (x: number | null | undefined) => x ?? NaN;
  const e = WYR2.eps;
  const rows = [
    { id: "W1", rule: "≥ v2 + 0,15", value: v(pro.phaseAcc), need: v(v2.phaseAcc) + 0.15, pass: v(pro.phaseAcc) >= v(v2.phaseAcc) + 0.15 - e },
    { id: "W3", rule: "≤ 0,05 và ≤ ½ v2", value: v(pro.staleRange), need: Math.min(0.05, v(v2.staleRange) / 2), pass: v(pro.staleRange) <= Math.min(0.05, v(v2.staleRange) / 2) + e },
    { id: "W2", rule: "≤ v2", value: v(pro.falseActive), need: v(v2.falseActive), pass: v(pro.falseActive) <= v(v2.falseActive) + e },
    { id: "W6", rule: "≥ v2 + 0,10", value: v(pro.eventF1), need: v(v2.eventF1) + 0.1, pass: v(pro.eventF1) >= v(v2.eventF1) + 0.1 - e },
    { id: "W7", rule: "≤ 0,01", value: v(pro.repaint), need: 0.01, pass: v(pro.repaint) <= 0.01 + e },
    { id: "W4a", rule: "≥ 0,75 và ≥ v2 + 0,15", value: v(pro.sideCommitted), need: Math.max(0.75, v(v2.sideCommitted) + 0.15), pass: v(pro.sideCommitted) >= Math.max(0.75, v(v2.sideCommitted) + 0.15) - e },
    { id: "W4b", rule: "≥ 0,40", value: v(pro.sideCoverage), need: 0.4, pass: v(pro.sideCoverage) >= 0.4 - e },
  ];
  return { rows, pass: rows.every((r) => r.pass) };
}

async function main() {
  const files = srcFiles();
  if (args.includes("--hashes")) {
    console.log(`- cấu hình: \`${cfgHash()}\`\n- mã nguồn: \`${srcHash(files)}\`\n- nhãn gốc: \`${GOLD.sha256}\`\n- nhãn chấm: \`${G4.sha256}\`\n- dữ liệu: \`${HIST ? dataHash(loadAll(HIST, SYMS, WYR2.cut)) : "(cần --hist)"}\`\n\n${files.length} tệp mã nguồn:\n${files.join("\n")}`);
    return;
  }
  process.env.WY_WP0_IMPORT = "1";
  const { walk: walkV2 } = await import("./wyckoff-wp0-baseline");
  const set = DRY ? DRYSET : G4;
  const cut = DRY ? DRYSET.asOf : WYR2.cut;
  const data = DRY ? await fetchAll([...DRYSET.symbols.map((s) => s.symbol)], cut) : loadAll(HIST, SYMS, cut);
  let preregCommit: string | null = null, marker: string | null = null;
  if (!DRY) {
    preregCommit = guard(files, data);
    // Dấu "đã bắt đầu": tạo ĐỘC QUYỀN trước lần gọi engine đầu tiên; KHÔNG xoá khi lỗi (tệp đặt trước §6).
    marker = path.join(path.dirname(path.resolve(HIST)), "WY-r2-DA-BAT-DAU.json");
    fs.writeFileSync(marker, JSON.stringify({ startedAt: new Date().toISOString(), preregCommit, cfgHash: cfgHash(), srcHash: srcHash(files), dataHash: dataHash(data), root: ROOT }, null, 1), { flag: "wx" });
  }
  const t0 = Date.now();
  const idxD = data.get("VNINDEX_D")!;
  const ix = indexClose(idxD);
  type Eng = "pro11" | "pro10" | "v2";
  type Row = { symbol: string; tf: Tf; engine: Eng; part: "all" | "late" | "early"; conf: "all" | "mh"; score: FrameScore };
  const rows: Row[] = [];
  const dwc = { same: 0, opp: 0 };
  const shape = { nEng: 0, nGold: 0, nFail: 0 };
  const sig: Signal[] = [];
  const perSymbol: Record<string, unknown> = {};
  const rand = rng(WYR2.seed);
  for (const s of set.symbols) {
    const dAll = data.get(`${s.symbol}_D`)!;
    const wAll = closedWeeks(data.get(`${s.symbol}_W`)!, cut);
    const wk = weekCtxFn(wAll);
    for (const tf of ["D", "W"] as const) {
      const f = s.frames[tf];
      const until = DRY ? f.inSampleUntil : cut;
      const bars = (tf === "D" ? dAll : wAll).filter((b) => b.date <= until); // thử ống: cắt tại mốc trong mẫu cho MỌI phần
      const wBars = wAll.filter((b) => b.date <= until);
      const dates = bars.map((b) => b.date);
      const fMH: GoldFrame = { ...f, structures: f.structures.filter((x) => x.confidence !== "low") };
      const preds: [Eng, ReturnType<typeof walk>][] = [
        ["pro11", walk(bars, f.from, until, tf, PRO_PARAMS_V11[tf], tf === "D" ? { bars: wBars, params: PRO_PARAMS_V11.W } : undefined)],
        ["pro10", walk(bars, f.from, until, tf, PRO_PARAMS[tf])],
        ["v2", walkV2(bars, f.from, tf, "v2", s.symbol === "VNINDEX")],
      ];
      const split = WYR2.timeSplitFrom[tf];
      const prevDay = dates.filter((d) => d < split).pop() ?? null;
      for (const [engine, pred] of preds) {
        const sc = (gf: GoldFrame, o: { from?: string; until?: string }) => scoreFrame(gf, pred, dates, { ...o, until: o.until ?? until, bars, exact: true });
        rows.push({ symbol: s.symbol, tf, engine, part: "all", conf: "all", score: sc(f, {}) });
        rows.push({ symbol: s.symbol, tf, engine, part: "all", conf: "mh", score: sc(fMH, {}) });
        if (!DRY) {
          rows.push({ symbol: s.symbol, tf, engine, part: "late", conf: "all", score: sc(f, { from: split }) });
          if (prevDay && prevDay >= f.from) rows.push({ symbol: s.symbol, tf, engine, part: "early", conf: "all", score: sc(f, { until: prevDay }) });
        }
      }
      // Mô tả hình dạng + DW (một lượt trên toàn chuỗi, như g3-eval) — chỉ engine 1.1.
      const wr = wyckoffPro(wBars, "W", PRO_PARAMS_V11.W);
      const full = tf === "D" ? wyckoffPro(bars, "D", PRO_PARAMS_V11.D, { weekSide: weekSideFn(wr, wBars, bars) }) : wr;
      const inS = full.structures.filter((x) => x.start >= f.from);
      shape.nEng += inS.length; shape.nGold += f.structures.length; shape.nFail += inS.filter((x) => x.status === "failed").length;
      if (tf === "D") for (const l of linkDayWeek(full, wr, wBars)) {
        const st = full.structures.find((x) => x.id === l.dayId)!;
        if (st.start < f.from) continue;
        if (l.relation === "same") dwc.same++; else if (l.relation === "opposite") dwc.opp++;
      }
      // (b) — VN-Index không tự so với chính nó (như WY-r1).
      if (s.symbol === "VNINDEX") continue;
      const r = phaseDSignals(s.symbol, bars, tf, f.from, until, ix, tf === "D" ? wk : null, rand);
      sig.push(...r.signals);
      perSymbol[`${s.symbol}_${tf}`] = { firstBar: bars[0]?.date, bars: bars.length, signals: r.signals.length, dropped: r.dropped, placeboPool: r.poolSize };
    }
    console.log(`${s.symbol} xong (${Math.round((Date.now() - t0) / 1000)} giây)`);
  }
  const pool = (p: (r: Row) => boolean) => poolScores(rows.filter(p).map((r) => r.score), false);
  const A: Record<string, ReturnType<typeof gateA>> = {};
  const desc: Record<string, Pooled> = {};
  for (const tf of ["D", "W"] as const) {
    const get = (e: Eng, part: Row["part"], conf: Row["conf"] = "all") => pool((r) => r.tf === tf && r.engine === e && r.part === part && r.conf === conf);
    A[tf] = gateA(get("pro11", "all"), get("v2", "all"));
    for (const e of ["pro11", "pro10", "v2"] as const) {
      desc[`${e}|${tf}|toàn bộ`] = get(e, "all");
      desc[`${e}|${tf}|vừa+cao`] = get(e, "all", "mh");
      if (!DRY) { desc[`${e}|${tf}|từ ${WYR2.timeSplitFrom[tf]} (W6 hồi cứu, W7 = toàn kỳ)`] = get(e, "late"); desc[`${e}|${tf}|trước ${WYR2.timeSplitFrom[tf]} (W6 hồi cứu, W7 = toàn kỳ)`] = get(e, "early"); }
    }
  }
  const B: Record<string, ReturnType<typeof testSide>> = {};
  for (const tf of ["D", "W"] as const) for (const side of ["long", "short"] as const)
    B[`${tf}|${side}`] = testSide(sig.filter((s) => s.tf === tf && s.side === side), tf, side);
  const shapeOut = { DW: dwc.same + dwc.opp ? dwc.same / (dwc.same + dwc.opp) : null, dwPairs: dwc.same + dwc.opp, structuresPerGold: shape.nEng / Math.max(1, shape.nGold), failRate: shape.nFail / Math.max(1, shape.nEng) };
  if (DRY) {
    console.log(`THỬ ỐNG (${DRYSET.version}, tập chỉnh, trong mẫu) — KHÔNG phải kết quả WY-r2.`);
    console.table(Object.fromEntries(Object.entries(A).map(([k, v]) => [k, Object.fromEntries(v.rows.map((r) => [r.id, Math.round(r.value * 1000) / 1000]))])));
    console.table(Object.fromEntries(Object.entries(B).map(([k, v]) => [k, { signals: v.signals, dates: v.dates }])));
    console.log(JSON.stringify(shapeOut), `Thời gian ${Math.round((Date.now() - t0) / 1000)} giây`);
    return;
  }
  const aPass = A.D.pass && A.W.pass;
  const bLong = B["D|long"].pass && B["W|long"].pass;
  const bShort = B["D|short"].pass && B["W|short"].pass;
  const report = {
    version: "WY-r2", runAt: new Date().toISOString(), preregCommit, cfgHash: cfgHash(), srcHash: srcHash(files), srcFiles: files, dataHash: dataHash(data),
    gold: WYR2.gold, engine: WY_PRO_V11_VERSION, constants: WYR2,
    gateA: { D: A.D, W: A.W, pass: aPass }, gateB: { tests: B, longPass: bLong, shortPass: bShort },
    decision: aPass ? "WY-r2 ĐẠT (cổng a)" : "WY-r2 KHÔNG ĐẠT (cổng a) → quy tắc dừng tệp 25 §4",
    descriptive: desc, shape: shapeOut, perSymbol, signals: sig,
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n", { flag: "wx" });
  fs.writeFileSync(marker!, JSON.stringify({ ...JSON.parse(fs.readFileSync(marker!, "utf8")), finishedAt: new Date().toISOString(), out: OUT }, null, 1));
  for (const tf of ["D", "W"] as const) { console.log(`CỔNG (a) · ${tf} · ${A[tf].pass ? "ĐẠT" : "KHÔNG ĐẠT"}`); console.table(A[tf].rows); }
  console.log("CỔNG (b)"); console.table(B);
  console.log(`(a) ${aPass ? "ĐẠT" : "KHÔNG ĐẠT"} · (b) mua ${bLong ? "ĐẠT" : "KHÔNG ĐẠT"} · bán ${bShort ? "ĐẠT" : "KHÔNG ĐẠT"} · ${Math.round((Date.now() - t0) / 1000)} giây`);
}

main().catch((e) => { console.error(e); process.exit(1); });
