// Wyckoff Pro · U1–U6 thử thêm / bớt CHỈ TRONG MẪU theo luật ở docs/wyckoff-pro/15 §2.
//   npx vite-node scripts/wyckoff-pro-ablation.ts [--hist=thư_mục_lịch_sử]
process.env.WY_PRO_EVAL_IMPORT = "1";
import fs from "node:fs";
import { poolScores, type FrameScore } from "../src/lib/quant-core/wyckoffPro/eval/score";
import type { ProParams } from "../src/lib/quant-core/wyckoffPro/engine";

type Tf = "D" | "W";
type Cfg = { D?: Partial<ProParams>; W?: Partial<ProParams>; u4?: boolean };
type Rows = { symbol: string; tf: Tf; score: FrameScore }[];
const { evalParams } = await import("./wyckoff-pro-eval");

/** J = W1 + W6 + ½(W4a + W4b) − W2 − 2·W3 (tệp 15 §2). */
const J = (x: ReturnType<typeof poolScores>) =>
  (x.phaseAcc ?? 0) + (x.eventF1 ?? 0) + 0.5 * ((x.sideCommitted ?? 0) + (x.sideCoverage ?? 0)) - (x.falseActive ?? 0) - 2 * (x.staleRange ?? 0);
const pool = (rows: Rows, tf: Tf, skip?: string) => poolScores(rows.filter((r) => r.tf === tf && r.symbol !== skip).map((r) => r.score));
const r3 = (x: number) => Math.round(x * 1000) / 1000;

const CANDS: { u: string; tfs: Tf[]; cfgs: ((tf: Tf) => Cfg)[]; label: string[] }[] = [
  { u: "U1", tfs: ["D", "W"], label: ["1.5", "2", "2.5"], cfgs: [1.5, 2, 2.5].map((k) => (tf: Tf) => ({ [tf]: { u1MinorK: k } })) },
  { u: "U2", tfs: ["D", "W"], label: ["0.5", "0.65", "0.8"], cfgs: [0.5, 0.65, 0.8].map((k) => (tf: Tf) => ({ [tf]: { u2DShare: k } })) },
  { u: "U3", tfs: ["D", "W"], label: ["on"], cfgs: [(tf: Tf) => ({ [tf]: { u3Expand: 1 } })] },
  { u: "U4", tfs: ["D"], label: ["on"], cfgs: [() => ({ u4: true })] },
  { u: "U5", tfs: ["D", "W"], label: ["1", "1.5", "2"], cfgs: [1, 1.5, 2].map((k) => (tf: Tf) => ({ [tf]: { u5SpringVol: k } })) },
  { u: "U6", tfs: ["D"], label: ["on"], cfgs: [(tf: Tf) => ({ [tf]: { u6Vn: 1 } })] },
];

function compare(base: Rows, cand: Rows, tf: Tf) {
  const b = pool(base, tf), c = pool(cand, tf);
  const syms = [...new Set(base.filter((r) => r.tf === tf).map((r) => r.symbol))];
  const loso = syms.map((s) => J(pool(cand, tf, s)) - J(pool(base, tf, s)));
  const worse =
    (b.phaseAcc ?? 0) - (c.phaseAcc ?? 0) > 0.02 || (b.eventF1 ?? 0) - (c.eventF1 ?? 0) > 0.02 ||
    (b.sideCommitted ?? 0) - (c.sideCommitted ?? 0) > 0.02 || (b.sideCoverage ?? 0) - (c.sideCoverage ?? 0) > 0.02 ||
    (c.falseActive ?? 0) - (b.falseActive ?? 0) > 0.02 || (c.staleRange ?? 0) > 0 || (c.repaint ?? 0) > 0.01;
  const dJ = J(c) - J(b);
  const pos = loso.filter((x) => x > 0).length;
  return { dJ: r3(dJ), loso: `${pos}/${syms.length}`, worse, keep: dJ >= 0.01 && pos >= Math.ceil(0.8 * syms.length) && !worse,
    W1: c.phaseAcc, W2: c.falseActive, W3: c.staleRange, W4a: c.sideCommitted, W4b: c.sideCoverage, W5k: c.rangeIoUKnown, W6: c.eventF1, W7: c.repaint };
}

const log: string[] = [];
const out = (s: string) => { console.log(s); log.push(s); };
const base = (await evalParams({})).rows as Rows;
for (const tf of ["D", "W"] as Tf[]) { const b = pool(base, tf); out(`NỀN ${tf}: J=${r3(J(b))} ${JSON.stringify({ W1: b.phaseAcc, W2: b.falseActive, W3: b.staleRange, W4a: b.sideCommitted, W4b: b.sideCoverage, W5k: b.rangeIoUKnown, W6: b.eventF1, W7: b.repaint })}`); }

// Bước 1: thêm từng U.
const kept: Record<Tf, { u: string; cfg: Cfg; label: string }[]> = { D: [], W: [] };
for (const c of CANDS) for (const tf of c.tfs) {
  let best: { label: string; cfg: Cfg; res: ReturnType<typeof compare> } | null = null;
  for (let k = 0; k < c.cfgs.length; k++) {
    const cfg = c.cfgs[k](tf);
    const rows = (await evalParams(cfg, tf === "D" && cfg.u4 ? ["D"] : [tf])).rows as Rows;
    const res = compare(base, rows, tf);
    out(`${c.u} ${tf} ${c.label[k]}: ${JSON.stringify(res)}`);
    if (!best || res.dJ > best.res.dJ) best = { label: c.label[k], cfg, res };
  }
  if (best && best.res.keep) kept[tf].push({ u: c.u, cfg: best.cfg, label: best.label });
  out(`→ ${c.u} ${tf}: ${best?.res.keep ? `GIỮ (${best.label})` : "BỎ"}`);
}

// Bước 2: bật cùng lúc, rồi bớt từng cái.
const merge = (xs: { cfg: Cfg }[], tf: Tf): Cfg => xs.reduce<Cfg>((a, x) => ({ ...a, u4: a.u4 || x.cfg.u4, [tf]: { ...(a[tf] ?? {}), ...(x.cfg[tf] ?? {}) } }), {});
const final: Record<Tf, string[]> = { D: [], W: [] };
const finalCfg: Cfg = {};
for (const tf of ["D", "W"] as Tf[]) {
  let set = kept[tf];
  if (!set.length) { out(`TỔ HỢP ${tf}: không có U nào được giữ`); continue; }
  const all = (await evalParams(merge(set, tf), [tf])).rows as Rows;
  out(`TỔ HỢP ${tf} [${set.map((x) => `${x.u}=${x.label}`).join(", ")}]: ${JSON.stringify(compare(base, all, tf))}`);
  if (set.length > 1) {
    const jAll = J(pool(all, tf));
    const keepSet = [];
    for (const x of set) {
      const rest = (await evalParams(merge(set.filter((y) => y !== x), tf), [tf])).rows as Rows;
      const drop = jAll - J(pool(rest, tf));
      out(`  bớt ${x.u}: J giảm ${r3(drop)} → ${drop >= 0.005 ? "giữ" : "bỏ"}`);
      if (drop >= 0.005) keepSet.push(x);
    }
    set = keepSet;
  }
  final[tf] = set.map((x) => `${x.u}=${x.label}`);
  const m = merge(set, tf);
  if (m.u4) finalCfg.u4 = true;
  finalCfg[tf] = m[tf];
  if (set.length) {
    const fin = (await evalParams(merge(set, tf), [tf])).rows as Rows;
    out(`CUỐI ${tf} [${final[tf].join(", ")}]: ${JSON.stringify(compare(base, fin, tf))}`);
  }
}
out(`KẾT QUẢ: ${JSON.stringify({ final, finalCfg })}`);
fs.writeFileSync("docs/wyckoff-pro/u1-u6-log.txt", log.join("\n") + "\n");
