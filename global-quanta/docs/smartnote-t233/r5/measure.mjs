// T-233 R5: đo MÔ TẢ — "Độ chuẩn hình" (shapeScore.ts, R3) có liên quan lợi suất vượt chuẩn T+20 không.
// Chỉ dữ liệu ≤ 2021-12-31 (chặng 2018–2021, bộ phát triển). Không chỉnh trọng số theo kết quả. Mô tả, chưa kiểm định.
// Dùng: node measure.mjs <thư mục ra>   (cần ảnh chụp T-232 ở SNAP; esbuild của repo để nạp shapeScore.ts nguyên bản).
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../../../");
const B = path.join(ROOT, "backend/src/market/strategies/");
const imp = (p) => import(pathToFileURL(path.join(B, p)).href);

// Engine Pattern Scanner đúng bộ sửa mặc định production (PSV2_DEFAULT: không I03 / I16 / I16W / I16WU).
const FX = await imp("pring/fixes.js");
FX.setPsv2Fixes(FX.PSV2_DEFAULT);
const ENGINE = FX.patternEngineVersion();
const V = await imp("pring/validate.js");
const { preparePattern, scanPatterns } = await imp("pring/index.js");
const { fromPring } = await imp("patternNotes.js");

// shapeScore.ts nguyên bản (không chép tay công thức) — biên dịch tạm ra thư mục hệ thống rồi nạp.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "t233-r5-"));
const shapeOut = path.join(tmp, "shapeScore.mjs");
await build({ entryPoints: [path.join(ROOT, "src/lib/ta-command-center/patternNotes/shapeScore.ts")], bundle: true, format: "esm", platform: "node", outfile: shapeOut, logLevel: "error" });
const { shapeScore } = await import(pathToFileURL(shapeOut).href);
fs.rmSync(tmp, { recursive: true, force: true });

const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const CUT = "2021-12-31", FROM = "2018-01-01", TO = CUT, H = 20, SEED = 20261226, ITERS = 10000;
const YEARS = ["2018", "2019", "2020", "2021"];
const OUT = process.argv[2] ?? HERE;
const P = V.PRING_PREREG;

// ---- dữ liệu (giá ×1000 như T-232); KHÔNG nạp nến sau CUT
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const uni = new Map();
for (const s of tickers) {
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${s}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value, floor: r.floor }));
  if (bars.length < 260) continue;
  const eligRaw = V.eligibility(bars);
  uni.set(s, { bars, elig: eligRaw.map((ok, t) => ok && bars[t].date >= FROM), fwd: { [H]: V.forward(bars, H) } });
}
const maxDate = Math.max(...[...uni.values()].map((u) => Date.parse(u.bars[u.bars.length - 1].date)));
if (new Date(maxDate).toISOString().slice(0, 10) > CUT) throw new Error("lọt nến sau CUT");
const bench = V.benchmark([...uni.values()], H);
const calendar = [...new Set([...uni.values()].flatMap((u) => u.bars.map((b) => b.date)))].sort();
const calIdx = new Map(calendar.map((d, i) => [d, i]));
const inStage = (date, h) => { const i = calIdx.get(date); const end = calendar[i + h]; return date >= FROM && date <= TO && !!end && end <= TO; };

// ---- sự kiện: ngày phá vỡ được xác nhận (CONFIRMED) như extractEvents, giữ nguyên mô hình để dựng NoteModel bằng fromPring
const raw = [];
for (const [s, u] of uni) {
  const S = preparePattern(u.bars), seen = new Set();
  for (let t = P.minBars - 1; t <= u.bars.length - 1 - P.endBuffer; t++) {
    if (!u.elig[t]) continue;
    const d = S.date[t];
    for (const p of scanPatterns(S, t)) {
      const key = `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`;
      if (p.breakout?.confirmDate !== d || seen.has(key)) continue;
      seen.add(key);
      const m = { ...fromPring({ ...p, timeframe: "D" }, null), stale: false };
      const sc = shapeScore(m);
      raw.push({ symbol: s, t, date: d, kind: "CONFIRMED", dir: p.dir, type: p.type, pScore: p.score, shape: sc.score, book: sc.book ? sc.book.passed / sc.book.total : null, levelsOk: sc.levelsOk, status: p.state });
    }
  }
}
const events = V.dedup(raw).map((e) => ({ ...e, x: V.excessOf(e, uni.get(e.symbol), bench, H) })).filter((e) => e.x != null && inStage(e.date, H) && e.shape != null);

// ---- thống kê mô tả
let seed = SEED; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
const ranks = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length); for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
const pearson = (a, b) => { const ma = mean(a), mb = mean(b); let s = 0, sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return s / Math.sqrt(sa * sb); };
const spearman = (a, b) => (a.length > 2 ? r3(pearson(ranks(a), ranks(b))) : null);
const byMonth = (rows) => { const m = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!m.has(k)) m.set(k, [0, 0]); const v = m.get(k); v[0] += r.y; v[1]++; } return m; };
function diffTest(A, Bp) { const a = byMonth(A), b = byMonth(Bp), ks = [...new Set([...a.keys(), ...b.keys()])].sort(), o = [];
  for (let k = 0; k < ITERS; k++) { let sa = 0, na = 0, sb = 0, nb = 0; for (let j = 0; j < ks.length; j++) { const key = ks[Math.floor(rnd() * ks.length)]; const x = a.get(key), y = b.get(key); if (x) { sa += x[0]; na += x[1]; } if (y) { sb += y[0]; nb += y[1]; } } if (na && nb) o.push(sa / na - sb / nb); }
  o.sort((p, q) => p - q); return { diff: r3(mean(A.map((r) => r.y)) - mean(Bp.map((r) => r.y))), ci95: [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])], months: ks.length }; }
/** Spearman theo khối tháng (bootstrap) để có khoảng tin cậy thô. */
function spearmanCi(rows, f) { const g = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(r); } const ks = [...g.keys()], o = [];
  for (let k = 0; k < 2000; k++) { const z = []; for (let j = 0; j < ks.length; j++) z.push(...g.get(ks[Math.floor(rnd() * ks.length)])); o.push(pearson(ranks(z.map(f)), ranks(z.map((r) => r.y)))); }
  o.sort((p, q) => p - q); return [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])]; }
/** Nhóm ba theo hạng (giá trị bằng nhau vào cùng nhóm). */
function terciles(rows, f) { const v = rows.map(f).sort((a, b) => a - b), q1 = v[Math.floor(v.length / 3)], q2 = v[Math.floor((2 * v.length) / 3)];
  const lo = rows.filter((r) => f(r) < q1), hi = rows.filter((r) => f(r) >= q2), mid = rows.filter((r) => f(r) >= q1 && f(r) < q2);
  const d = (z) => ({ n: z.length, meanY: r3(mean(z.map((r) => r.y))), hitPct: r3((z.filter((r) => r.y > 0).length / (z.length || 1)) * 100), range: z.length ? [Math.min(...z.map(f)), Math.max(...z.map(f))] : null });
  return { cuts: [q1, q2], low: d(lo), mid: d(mid), high: d(hi), highMinusLow: lo.length && hi.length ? diffTest(hi, lo) : null }; }

/** y = lợi suất vượt chuẩn "đúng hướng" (%): mô hình tăng = x (đã trừ phí), mô hình giảm = −x. */
function analyse(rows) {
  const z = rows.map((e) => ({ ...e, y: e.dir === "bull" ? e.x : -e.x }));
  if (z.length < 30) return { n: z.length, note: "ít hơn 30 sự kiện — không thống kê" };
  const dist = {}; for (const e of z) { const k = String(e.shape); dist[k] = (dist[k] ?? 0) + 1; }
  return {
    n: z.length, meanY: r3(mean(z.map((e) => e.y))),
    shape: { spearman: spearman(z.map((e) => e.shape), z.map((e) => e.y)), spearmanCi95: spearmanCi(z, (e) => e.shape), terciles: terciles(z, (e) => e.shape) },
    pringScore: { spearman: spearman(z.map((e) => e.pScore), z.map((e) => e.y)), terciles: terciles(z, (e) => e.pScore) },
    corrShapePring: spearman(z.map((e) => e.shape), z.map((e) => e.pScore)),
    levels: { ok: { n: z.filter((e) => e.levelsOk === true).length, meanY: r3(mean(z.filter((e) => e.levelsOk === true).map((e) => e.y))) }, wrong: { n: z.filter((e) => e.levelsOk === false).length, meanY: r3(mean(z.filter((e) => e.levelsOk === false).map((e) => e.y))) }, missing: z.filter((e) => e.levelsOk == null).length },
    byYear: Object.fromEntries(YEARS.map((y) => { const w = z.filter((e) => e.date.startsWith(y)); return [y, { n: w.length, meanY: r3(mean(w.map((e) => e.y))), spearmanShape: spearman(w.map((e) => e.shape), w.map((e) => e.y)) }]; })),
    shapeDist: dist,
  };
}

const res = {
  id: "T-233-R5", label: "Mô tả, chưa kiểm định", engine: ENGINE, cut: CUT, stage: [FROM, TO], horizon: H, seed: SEED,
  event: "CONFIRMED (Pattern Scanner khung ngày), dedup 20 phiên / mã / hướng; y = vượt chuẩn T+20 đúng hướng, mô hình tăng trừ phí 0,6%",
  note: "Tại ngày xác nhận, vòng đời luôn 'còn hiệu lực' và dữ liệu luôn mới -> hai phần này hằng số; điểm chỉ khác nhau ở tiêu chí sách và thứ tự mức giá.",
  universe: uni.size, rawEvents: raw.length,
  all: analyse(events), bull: analyse(events.filter((e) => e.dir === "bull")), bear: analyse(events.filter((e) => e.dir === "bear")),
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "r5-result.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
