// Elliott Pro v5 — nghiên cứu MÔ TẢ, vòng 2 (24/12/2026). CHỈ dữ liệu TRƯỚC 2025-01-01 (giai đoạn khoá theo CLAUDE.md).
// Mẫu: VNINDEX + 30 mã VN30 (giá điều chỉnh, cùng nguồn lịch sử dài của EW-r1). Engine ew-v4.2 (buildTreeV42) — không đổi engine.
//   P4. Tỷ lệ Fibonacci "theo sách" trên mẫu GỘP: trúng ±5% so với hoán vị TRONG cùng mã + cùng bậc (tránh phồng do ghép khác thang).
//   P5. Kiểm ngược DỰ BÁO tỷ lệ: học trên cấu trúc kết thúc < 2020, thử trên 2020–2024.
//       So mức sách (chọn TRƯỚC, mỗi loại một mức) với trung vị VN của phần học: sai số |ln(thực/dự báo)|, độ phủ dải 25–75%.
//   P6. Luân phiên sóng 2 / sóng 4 (nhọn = zigzag; ngang = phẳng / tam giác / kết hợp) — so với bảng Neely (luân phiên 61,8%).
//   P7. Ràng buộc định lượng kiểu Neely: tỉ lệ cấu trúc engine đếm THOẢ từng ràng buộc (mô tả, không đổi engine).
// Chạy: npx vite-node scripts/elliott-v5-research2.ts [thư mục lịch sử] > kết-quả.json
import os from "node:os";
import path from "node:path";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { buildTreeV42 } from "../src/lib/quant-core/elliott/v4/engineV42";
import type { WaveNode } from "../src/lib/quant-core/elliott/v3/waveTree";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const CUTOFF = "2025-01-01", SPLIT = "2020-01-01";
const SYMBOLS = ["VNINDEX", "ACB", "BCM", "BID", "BVH", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG", "MBB", "MSN", "MWG", "PLX", "POW", "SAB", "SHB", "SSB", "SSI",
  "STB", "TCB", "TPB", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VRE"];
const TOL = 0.05;
const near = (x: number, lv: number[]) => lv.some((l) => Math.abs(x / l - 1) <= TOL);
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
function shuffle<T>(a: T[], r: () => number) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const q = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.max(0, Math.round(p * (b.length - 1))))] : NaN; };
const len = (n: WaveNode) => Math.abs(n.end.price - n.start.price);
const SHARP = new Set(["ZZ", "DZ"]), SIDE = new Set(["FL", "EX-FL", "RFL", "TR", "RTR", "ETR", "D3", "T3"]);

/** Mức sách CHỌN TRƯỚC cho mỗi loại (một mức, câu "thường/chủ yếu" của sách tr. 41–42) + bộ mức để đếm trúng. */
const TYPES: Record<string, { book: number; levels: number[]; page: string }> = {
  "W2/W1": { book: 0.618, levels: [0.382, 0.5, 0.618], page: "tr. 41: sóng 2 hồi chủ yếu 61,8%" },
  "W3/W1": { book: 1.618, levels: [1.618, 2.618], page: "tr. 41: sóng 3 ≈ 161,8% sóng 1" },
  "W4/W3": { book: 0.382, levels: [0.236, 0.382], page: "tr. 42: sóng 4 thường hồi 38,2% sóng 3" },
  "W5/W1": { book: 1.0, levels: [0.618, 1], page: "tr. 42: sóng 5 thường bằng sóng 1" },
  "B/A zigzag": { book: 0.618, levels: [0.382, 0.618], page: "tr. 42: B hồi 38,2% hoặc 61,8% A" },
  "C/A": { book: 1.0, levels: [0.618, 1, 1.618], page: "tr. 42: nhìn chung C bằng A" },
};
type Sample = { sym: string; type: string; num: number; den: number; end: string; lvl: number };

/** Hoán vị TRONG từng tầng (cùng mã + cùng bậc): không ghép tử/mẫu khác thang -> phép thử không bị phồng. */
function stratShuffle(num: number[], groups: string[], r: () => number) {
  const out = [...num]; const by = new Map<string, number[]>();
  groups.forEach((g, i) => { if (!by.has(g)) by.set(g, []); by.get(g)!.push(i); });
  for (const idx of by.values()) { const vals = shuffle(idx.map((i) => num[i]), r); idx.forEach((i, k) => { out[i] = vals[k]; }); }
  return out;
}
/** Zigzag thuần 10% trên giá đóng cửa (không dùng engine): cặp (nhịp sau, nhịp trước). */
function zigRatios(c: { close: number }[], pct = 0.1) {
  const th = Math.log(1 + pct); const px: number[] = [c[0].close]; let dir = 0, ext = 0;
  for (let i = 1; i < c.length; i++) {
    if (dir === 1 && c[i].close > c[ext].close) ext = i;
    else if (dir === -1 && c[i].close < c[ext].close) ext = i;
    const d = Math.log(c[i].close / c[ext].close);
    if (dir === 0) { if (Math.abs(Math.log(c[i].close / c[0].close)) >= th) { dir = c[i].close > c[0].close ? 1 : -1; ext = i; } continue; }
    if ((dir === 1 && d <= -th) || (dir === -1 && d >= th)) { px.push(c[ext].close); dir = -dir; ext = i; }
  }
  const sw = px.slice(1).map((p, i) => Math.abs(p - px[i]));
  return sw.slice(1).map((x, i) => ({ num: x, den: sw[i] }));
}


async function main() {
  const hist = createElliottHistory({ dir });
  const samples: Sample[] = []; const alt: { sym: string; w2: string; w4: string; end: string }[] = [];
  const neely: Record<string, { ok: number; n: number; rule: string }> = {
    "IM: w2 < w1": { ok: 0, n: 0, rule: "sóng 2 ngắn hơn sóng 1 (giá)" },
    "IM: w3 > w2": { ok: 0, n: 0, rule: "sóng 3 dài hơn sóng 2" },
    "IM: w5 ≥ 0,7·w4": { ok: 0, n: 0, rule: "bảng Neely (ảnh mẫu)" },
    "IM: 1 trong 1/3/5 mở rộng (≥ 1,618 × sóng đẩy dài thứ hai)": { ok: 0, n: 0, rule: "nguyên tắc mở rộng" },
    "ZZ: B < A": { ok: 0, n: 0, rule: "zigzag: B ngắn hơn A" },
    "ZZ: C > 0,7·B": { ok: 0, n: 0, rule: "bảng Neely" },
    "FL: 0,5·A ≤ B < 2·A": { ok: 0, n: 0, rule: "bảng Neely; sách tr. 28: B hồi > 61,8% A" },
    "FL: B ≥ 0,618·A": { ok: 0, n: 0, rule: "sách tr. 28" },
  };
  const per: Record<string, number> = {}; const errors: Record<string, string> = {};
  const zz: { num: number; den: number; g: string }[] = [];
  for (const sym of SYMBOLS) {
    try {
      const res = await hist.get({ symbol: sym, tf: "D" });
      const daily = res.rows.filter((r: [string]) => r[0] < CUTOFF).map((r: [string, number, number, number, number, number]) =>
        ({ date: r[0], time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
      if (daily.length < 500) { errors[sym] = `chỉ ${daily.length} phiên`; continue; }
      // buildTreeV42 chỉ dựng trên ~532 phiên cuối -> dựng ở mỗi mốc cuối năm 2015–2024 để gom cấu trúc của từng giai đoạn.
      const seen = new Set<string>(); let k = 0;
      const trees = [];
      for (let y = 2015; y <= 2024; y++) {
        const sub = daily.filter((b: { date: string }) => b.date <= `${y}-12-31`);
        if (sub.length < 300) continue;
        const tt = buildTreeV42(sub as never); if (tt) trees.push(tt);
      }
      if (!trees.length) { errors[sym] = "không dựng được cây"; continue; }
      zz.push(...zigRatios(daily).map((x) => ({ ...x, g: sym })));
      for (const t of trees) for (const level of t.levels) for (const n of level) {
        const key = `${String(n.start.time).slice(0, 10)}|${String(n.end.time).slice(0, 10)}|${n.pattern}`;
        if (!n.complete || seen.has(key) || n.children.length < 3) continue;
        seen.add(key);
        const c = n.children, end = String(n.end.time).slice(0, 10);
        const add = (type: string, a: number, b: number) => { if (a > 0 && b > 0) { samples.push({ sym, type, num: a, den: b, end, lvl: n.level }); k++; } };
        if (n.pattern === "IM" && c.length === 5) {
          const [w1, w2, w3, w4, w5] = c.map(len);
          add("W2/W1", w2, w1); add("W3/W1", w3, w1); add("W4/W3", w4, w3); add("W5/W1", w5, w1);
          const chk = (name: string, ok: boolean) => { neely[name].n++; if (ok) neely[name].ok++; };
          chk("IM: w2 < w1", w2 < w1); chk("IM: w3 > w2", w3 > w2); chk("IM: w5 ≥ 0,7·w4", w5 >= 0.7 * w4);
          const m = [w1, w3, w5].sort((a, b) => b - a); chk("IM: 1 trong 1/3/5 mở rộng (≥ 1,618 × sóng đẩy dài thứ hai)", m[0] >= 1.618 * m[1]);
          const pat = (x: WaveNode) => (x.pattern && SHARP.has(x.pattern) ? "nhọn" : x.pattern && SIDE.has(x.pattern) ? "ngang" : null);
          const p2 = pat(c[1]), p4 = pat(c[3]);
          if (p2 && p4) alt.push({ sym, w2: p2, w4: p4, end });
        } else if ((n.pattern === "ZZ" || n.pattern === "FL" || n.pattern === "EX-FL") && c.length === 3) {
          const [a, b, cc] = c.map(len);
          add("C/A", cc, a);
          if (n.pattern === "ZZ") {
            add("B/A zigzag", b, a);
            neely["ZZ: B < A"].n++; if (b < a) neely["ZZ: B < A"].ok++;
            neely["ZZ: C > 0,7·B"].n++; if (cc > 0.7 * b) neely["ZZ: C > 0,7·B"].ok++;
          } else {
            neely["FL: 0,5·A ≤ B < 2·A"].n++; if (b >= 0.5 * a && b < 2 * a) neely["FL: 0,5·A ≤ B < 2·A"].ok++;
            neely["FL: B ≥ 0,618·A"].n++; if (b >= 0.618 * a) neely["FL: B ≥ 0,618·A"].ok++;
          }
        }
      }
      per[sym] = k;
    } catch (e) { errors[sym] = String((e as Error)?.message ?? e).slice(0, 80); }
  }

  // P4 — trúng ±5% so với hoán vị (xáo tử số trong cùng loại)
  const P4: Record<string, unknown> = {};
  for (const [type, cfg] of Object.entries(TYPES)) {
    const s = samples.filter((x) => x.type === type); const n = s.length;
    if (n < 10) { P4[type] = { n }; continue; }
    const num = s.map((x) => x.num), den = s.map((x) => x.den);
    const hit = num.filter((x, i) => near(x / den[i], cfg.levels)).length / n;
    const r = rng(17); let ge = 0, sum = 0;
    const grp = s.map((x) => `${x.sym}|${x.lvl}`);
    for (let k = 0; k < 2000; k++) { const sh = stratShuffle(num, grp, r); const h = sh.filter((x, i) => near(x / den[i], cfg.levels)).length / n; sum += h; if (h >= hit) ge++; }
    const ratios = s.map((x) => x.num / x.den);
    P4[type] = { n, hit: +hit.toFixed(3), nullMean: +(sum / 2000).toFixed(3), p: +((ge + 1) / 2001).toFixed(4),
      p10: +q(ratios, 0.1).toFixed(3), p25: +q(ratios, 0.25).toFixed(3), p50: +q(ratios, 0.5).toFixed(3), p75: +q(ratios, 0.75).toFixed(3), p90: +q(ratios, 0.9).toFixed(3) };
  }

  // P5 — học < 2020, thử 2020–2024
  const P5: Record<string, unknown> = {};
  for (const [type, cfg] of Object.entries(TYPES)) {
    const tr = samples.filter((x) => x.type === type && x.end < SPLIT).map((x) => x.num / x.den);
    const te = samples.filter((x) => x.type === type && x.end >= SPLIT);
    if (tr.length < 10 || te.length < 10) { P5[type] = { train: tr.length, test: te.length, note: "mẫu chưa đủ" }; continue; }
    const med = q(tr, 0.5), lo = q(tr, 0.25), hi = q(tr, 0.75);
    const eBook = te.map((x) => Math.abs(Math.log(x.num / (x.den * cfg.book))));
    const eEmp = te.map((x) => Math.abs(Math.log(x.num / (x.den * med))));
    const cover = te.filter((x) => { const r = x.num / x.den; return r >= lo && r <= hi; }).length / te.length;
    // bootstrap 95% cho hiệu trung vị sai số (sách − VN)
    const r = rng(29); const diffs: number[] = [];
    for (let k = 0; k < 2000; k++) { const idx = te.map(() => Math.floor(r() * te.length)); diffs.push(q(idx.map((i) => eBook[i]), 0.5) - q(idx.map((i) => eEmp[i]), 0.5)); }
    P5[type] = { train: tr.length, test: te.length, bookLevel: cfg.book, page: cfg.page, vnMedianTrain: +med.toFixed(3), band25_75Train: [+lo.toFixed(3), +hi.toFixed(3)],
      medAbsLogErrBook: +q(eBook, 0.5).toFixed(3), medAbsLogErrVN: +q(eEmp, 0.5).toFixed(3),
      diffBookMinusVN: +q(diffs, 0.5).toFixed(3), ci95: [+q(diffs, 0.025).toFixed(3), +q(diffs, 0.975).toFixed(3)], coverage25_75Test: +cover.toFixed(3) };
  }

  // P6 — luân phiên
  const cnt = (f: (x: typeof alt[number]) => boolean) => alt.filter(f).length;
  const P6 = { n: alt.length, "nhọn/ngang": cnt((x) => x.w2 === "nhọn" && x.w4 === "ngang"), "ngang/nhọn": cnt((x) => x.w2 === "ngang" && x.w4 === "nhọn"),
    "nhọn/nhọn": cnt((x) => x.w2 === "nhọn" && x.w4 === "nhọn"), "ngang/ngang": cnt((x) => x.w2 === "ngang" && x.w4 === "ngang"),
    alternatingShare: alt.length ? +((cnt((x) => x.w2 !== x.w4)) / alt.length).toFixed(3) : null, neelyReference: "Neely (ảnh mẫu): luân phiên 61,8%; nhọn/ngang 53,6%; ngang/ngang 29,6%" };

  // P2 gộp — zigzag thuần 10%, mức 0,382 / 0,5 / 0,618, hoán vị
  const zn = zz.map((x) => x.num), zd = zz.map((x) => x.den), LV = [0.382, 0.5, 0.618];
  const zhit = zn.filter((x, i) => near(x / zd[i], LV)).length / Math.max(1, zn.length);
  let zge = 0, zsum = 0; const zr = rng(41);
  const zg = zz.map((x) => x.g);
  for (let k = 0; k < 2000; k++) { const sh = stratShuffle(zn, zg, zr); const h = sh.filter((x, i) => near(x / zd[i], LV)).length / zn.length; zsum += h; if (h >= zhit) zge++; }
  const P2pooled = { n: zn.length, hit: +zhit.toFixed(3), nullMean: +(zsum / 2000).toFixed(3), p: +((zge + 1) / 2001).toFixed(4), median: +q(zn.map((x, i) => x / zd[i]), 0.5).toFixed(3) };

  // Nhãn chuẩn gold-1 (người duyệt): xung lực 0-1-2-3-5 cùng bậc -> có sóng mở rộng (≥ 1,618 × sóng đẩy dài thứ hai) không?
  const gold = (await import("../src/lib/quant-core/elliott/gold/vnindex.gold.json")).default as { frames: Record<string, { pivots: { date: string; price: number; labels: { degree: string; label: string }[] }[] }> };
  const goldImp: { frame: string; degree: string; from: string; ext: boolean; ratios: number[] }[] = [];
  for (const [f, fr] of Object.entries(gold.frames)) {
    const byDeg: Record<string, { label: string; price: number; date: string }[]> = {};
    for (const pv of fr.pivots) for (const lb of pv.labels) (byDeg[lb.degree] ??= []).push({ label: lb.label, price: pv.price, date: pv.date });
    for (const [deg, arr] of Object.entries(byDeg)) for (let i = 0; i + 5 < arr.length; i++) {
      if (arr.slice(i, i + 6).map((x) => x.label).join("") !== "012345") continue;
      const P = arr.slice(i, i + 6).map((x) => x.price); const w = [1, 3, 5].map((k) => Math.abs(P[k] - P[k - 1]));
      const m = [...w].sort((a, b) => b - a);
      goldImp.push({ frame: f, degree: deg, from: arr[i].date, ext: m[0] >= 1.618 * m[1], ratios: w.map((x) => +(x / m[1]).toFixed(2)) });
    }
  }
  const P7 = Object.fromEntries(Object.entries(neely).map(([k, v]) => [k, { ...v, share: v.n ? +(v.ok / v.n).toFixed(3) : null }]));
  console.log(JSON.stringify({ cutoff: CUTOFF, split: SPLIT, tolerance: TOL, symbols: SYMBOLS.length, structuresPerSymbol: per, errors, totalSamples: samples.length, P2pooled, P4, P5, P6, P7, goldImpulses: goldImp, goldExtensionShare: goldImp.length ? +(goldImp.filter((x) => x.ext).length / goldImp.length).toFixed(3) : null }, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
