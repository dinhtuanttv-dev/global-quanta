// Elliott Pro v5 — nghiên cứu MÔ TẢ (không phải kiểm định đặt trước) cho đặc tả "Bản đồ cấu trúc sóng + chiếu sóng".
// Ba phép đo trên VNINDEX Ngày (lịch sử dài từ 2000, cùng nguồn EW-r1):
//   P1. Tỷ lệ Fibonacci "theo sách" trong các cấu trúc ĐÃ XONG mà engine v4.2 đếm — so với phép hoán vị (null).
//   P2. Độc lập engine: tỷ lệ hồi của nhịp zigzag thuần (5% / 10% / 20%) có dồn về 0,382 / 0,5 / 0,618 không — hoán vị.
//   P3. Đi tiến 2 năm gần nhất (bước 5 phiên): cách đếm chính lật bao nhiêu, bộ 3 cách đếm có chứa cách đếm kế tiếp,
//       và mục tiêu 1 của dòng bậc cao nhất có tới trước mức vô hiệu không (trong 120 phiên).
// Chạy: npx vite-node scripts/elliott-v5-research.ts [thư mục lịch sử] > kết-quả.json
import os from "node:os";
import path from "node:path";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { buildTreeV42 } from "../src/lib/quant-core/elliott/v4/engineV42";
import { buildV4Model } from "../src/lib/quant-core/elliott/v4/panelModel";
import type { WaveNode } from "../src/lib/quant-core/elliott/v3/waveTree";

type Bar = { date: string; time: string; open: number; high: number; low: number; close: number; volume: number };
const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));

// Xáo trộn có hạt giống (kết quả lặp lại được).
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
function shuffle<T>(a: T[], r: () => number) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const TOL = 0.05;                                                     // ±5% tương đối quanh mỗi mức
const near = (x: number, lv: number[]) => lv.some((l) => Math.abs(x / l - 1) <= TOL);

/** Tỷ lệ trúng thật so với 2000 lần hoán vị tử số (giữ mẫu số): p = tỉ lệ hoán vị ≥ thật. */
function permTest(num: number[], den: number[], levels: number[], seed = 7) {
  const n = num.length;
  if (n < 8) return { n, hit: null, nullMean: null, p: null };
  const hit = num.filter((x, i) => near(x / den[i], levels)).length / n;
  const r = rng(seed); let ge = 0, sum = 0;
  for (let k = 0; k < 2000; k++) { const s = shuffle(num, r); const h = s.filter((x, i) => near(x / den[i], levels)).length / n; sum += h; if (h >= hit) ge++; }
  return { n, hit, nullMean: sum / 2000, p: (ge + 1) / 2001 };
}

const len = (n: WaveNode) => Math.abs(n.end.price - n.start.price);
const bars = (n: WaveNode) => Math.max(1, n.end.i - n.start.i);

function p1(daily: Bar[]) {
  const t = buildTreeV42(daily as never);
  if (!t) return null;
  const seen = new Set<string>();
  const S: Record<string, { num: number[]; den: number[]; levels: number[]; book: string }> = {
    "W2/W1": { num: [], den: [], levels: [0.382, 0.5, 0.618], book: "sóng 2 hồi 0,382–0,618 sóng 1 (tr. 9, 41)" },
    "W3/W1": { num: [], den: [], levels: [1.618, 2.618], book: "sóng 3 ≈ 1,618 hoặc 2,618 sóng 1 (tr. 9, 41)" },
    "W4/W3": { num: [], den: [], levels: [0.236, 0.382], book: "sóng 4 hồi 0,236–0,382 sóng 3 (tr. 41–42)" },
    "W5/W1": { num: [], den: [], levels: [0.618, 1], book: "sóng 5 ≈ sóng 1 hoặc 0,618 sóng 1 (tr. 42)" },
    "W5/(W1+W3)": { num: [], den: [], levels: [0.618], book: "sóng 5 ≈ 0,618 × (sóng 1 + sóng 3) (tr. 42)" },
    "B/A (zigzag)": { num: [], den: [], levels: [0.382, 0.618], book: "zigzag: B hồi 0,382 hoặc 0,618 A (tr. 42)" },
    "C/A (zigzag, flat)": { num: [], den: [], levels: [0.618, 1, 1.618], book: "C ≈ A hoặc 1,618 A; tối thiểu 0,618 A (tr. 42)" },
    "T(W5)/T(W1) thời gian": { num: [], den: [], levels: [0.618, 1, 1.618], book: "(không có trong sách — thời gian, đối chứng)" },
  };
  const push = (k: string, a: number, b: number) => { if (a > 0 && b > 0) { S[k].num.push(a); S[k].den.push(b); } };
  let im = 0, zz = 0;
  for (const level of t.levels) for (const n of level) {
    const key = `${n.start.i}-${n.end.i}-${n.pattern}`;
    if (!n.complete || seen.has(key) || n.children.length < 3) continue;
    seen.add(key);
    const c = n.children;
    if (n.pattern === "IM" && c.length === 5) {
      im++;
      push("W2/W1", len(c[1]), len(c[0])); push("W3/W1", len(c[2]), len(c[0])); push("W4/W3", len(c[3]), len(c[2]));
      push("W5/W1", len(c[4]), len(c[0])); push("W5/(W1+W3)", len(c[4]), len(c[0]) + len(c[2])); push("T(W5)/T(W1) thời gian", bars(c[4]), bars(c[0]));
    } else if ((n.pattern === "ZZ" || n.pattern === "FL" || n.pattern === "EX-FL") && c.length === 3) {
      zz++;
      if (n.pattern === "ZZ") push("B/A (zigzag)", len(c[1]), len(c[0]));
      push("C/A (zigzag, flat)", len(c[2]), len(c[0]));
    }
  }
  const out: Record<string, unknown> = { impulses: im, abcs: zz };
  for (const [k, v] of Object.entries(S)) out[k] = { book: v.book, levels: v.levels, ...permTest(v.num, v.den, v.levels), median: v.num.length ? median(v.num.map((x, i) => x / v.den[i])) : null };
  return out;
}
function median(a: number[]) { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; }

/** Zigzag thuần theo % trên giá đóng cửa (log), không dùng engine Elliott. */
function zigzag(c: Bar[], pct: number) {
  const th = Math.log(1 + pct);
  const piv: number[] = [0]; let dir = 0; let ext = 0;
  for (let i = 1; i < c.length; i++) {
    const d = Math.log(c[i].close / c[ext].close);
    if (dir >= 0 && c[i].close > c[ext].close && dir === 1) ext = i;
    else if (dir <= 0 && c[i].close < c[ext].close && dir === -1) ext = i;
    if (dir === 0 && Math.abs(d) >= th) { dir = d > 0 ? 1 : -1; ext = i; continue; }
    if (dir === 1 && Math.log(c[i].close / c[ext].close) <= -th) { piv.push(ext); dir = -1; ext = i; }
    else if (dir === -1 && Math.log(c[i].close / c[ext].close) >= th) { piv.push(ext); dir = 1; ext = i; }
  }
  return piv.map((i) => c[i].close);
}
function p2(daily: Bar[]) {
  const out: Record<string, unknown> = {};
  for (const pct of [0.05, 0.1, 0.2]) {
    const px = zigzag(daily, pct);
    const sw = px.slice(1).map((p, i) => Math.abs(p - px[i]));
    const num = sw.slice(1), den = sw.slice(0, -1);
    out[`zigzag ${pct * 100}%`] = { swings: sw.length, ...permTest(num, den, [0.382, 0.5, 0.618], 11), median: median(num.map((x, i) => x / den[i])) };
  }
  return out;
}

function p3(daily: Bar[]) {
  const steps: { date: string; primary: string; set: string[]; t1: number | null; inv: { price: number; side: string } | null; dir: number | null }[] = [];
  const end = daily.length, start = Math.max(260, end - 500);
  const t0 = Date.now();
  for (let k = start; k <= end; k += 5) {
    const m = buildV4Model(daily.slice(0, k) as never);
    if (!m || !m.cards.length) continue;
    const top = m.rows[0];
    steps.push({ date: daily[k - 1].date, primary: m.cards[0].text, set: m.cards.map((c) => c.text),
      t1: top?.targets?.[0]?.price ?? null, inv: top?.invalidation ? { price: top.invalidation.price, side: top.invalidation.side } : null, dir: top?.current?.dir ?? null });
  }
  let flips = 0, covered = 0, pairs = 0;
  const runs: number[] = []; let run = 1;
  for (let i = 1; i < steps.length; i++) {
    pairs++;
    if (steps[i].primary !== steps[i - 1].primary) { flips++; runs.push(run); run = 1; } else run++;
    if (steps[i - 1].set.includes(steps[i].primary)) covered++;
  }
  runs.push(run);
  // Mục tiêu 1 vs vô hiệu, chỉ tính khi cách đếm/mục tiêu thay đổi (tránh đếm trùng cùng một dự báo).
  const idx = new Map(daily.map((b, i) => [b.date, i]));
  const outc: string[] = []; let lastKey = "";
  for (const s of steps) {
    if (s.t1 == null || !s.inv || s.dir == null) continue;
    const key = `${s.primary}|${Math.round(s.t1)}|${Math.round(s.inv.price)}`;
    if (key === lastKey) continue; lastKey = key;
    const i0 = idx.get(s.date)!; let res = "mở";
    for (let j = i0 + 1; j < Math.min(daily.length, i0 + 121); j++) {
      const b = daily[j];
      const hitT = s.dir > 0 ? b.high >= s.t1 : b.low <= s.t1;
      const hitI = s.inv.side === "below" ? b.low <= s.inv.price : b.high >= s.inv.price;
      if (hitT && hitI) { res = "cả hai cùng phiên"; break; }
      if (hitT) { res = "trúng"; break; }
      if (hitI) { res = "vô hiệu"; break; }
    }
    outc.push(res);
  }
  const cnt = (x: string) => outc.filter((o) => o === x).length;
  const closed = cnt("trúng") + cnt("vô hiệu");
  return { steps: steps.length, first: steps[0]?.date, last: steps.at(-1)?.date, secondsPerStep: +((Date.now() - t0) / 1000 / Math.max(1, steps.length)).toFixed(2),
    flipsPer20: pairs ? +(flips / pairs * 20).toFixed(2) : null, coverageNextPrimaryInSet: pairs ? +(covered / pairs).toFixed(3) : null,
    meanRunSteps: +(runs.reduce((a, b) => a + b, 0) / runs.length).toFixed(2), maxRunSteps: Math.max(...runs),
    projections: { distinct: outc.length, hit: cnt("trúng"), invalid: cnt("vô hiệu"), both: cnt("cả hai cùng phiên"), open: cnt("mở"), hitRateClosed: closed ? +(cnt("trúng") / closed).toFixed(3) : null } };
}

async function main() {
  const res = await createElliottHistory({ dir }).get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const out = { symbol: "VNINDEX", bars: daily.length, from: daily[0].date, to: daily.at(-1)!.date, tolerance: TOL, P1: p1(daily), P2: p2(daily), P3: p3(daily) };
  console.log(JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
