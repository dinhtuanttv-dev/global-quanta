// Elliott Pro v5 — KIỂM NGƯỢC sau tích hợp (EV1). MÔ TẢ, chỉ dữ liệu < 2025-01-01, không đổi engine / tham số.
//   Đi tiến 2016–2024, mỗi STEP phiên dựng bản đồ v5 (buildElliottMap) CHỈ trên nến ≤ t, mang thư viện của bước trước sang (như người
//   dùng mở bảng mỗi tuần). Đo:
//   L. Ổn định câu chuyện: cách đếm "đang theo dõi" (activeId) đổi bao nhiêu lần / 100 bước, so với hạng 1 của engine; bao nhiêu lần
//      đổi là do vô hiệu thật.
//   S. Lớp kịch bản (I-1): kịch bản ew-scn-1.0 của các cách đếm, ghi lần đầu thấy, vòng đời chỉ trên nến sau ngày ghi; hai chuẩn (I-3).
//   P. Dải chiếu (Y-6): dải 25–75% ghi lúc sóng ĐANG CHẠY; khi sóng đó xong (thấy ở bước sau) đo tỷ lệ thật -> độ phủ, so mức sách.
//   R. Luật: tỉ lệ phương án chiếu tại p50 bị từ chối vì luật cứng (kiểm tính hợp lý).
// Chạy: npx vite-node scripts/elliott-v5-backtest.ts [thư mục lịch sử] > kết-quả.json
import os from "node:os";
import path from "node:path";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { evaluateLifecycle } from "../src/lib/quant-core/elliott/v3/scenarios";
import { buildElliottMap, empiricalBands, nextWaveSpec, positionPath, projectStep, scenariosForCount, scoreTwoBaselines, waveSpec,
  lenOf, type LedgerRow, type WaveCount } from "../src/lib/quant-core/elliott/v5";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const CUTOFF = "2025-01-01", START = "2016-01-01", SPLIT = "2020-01-01", STEP = Number(process.env.STEP ?? 5);
const SYMBOLS = (process.env.SYMBOLS ?? "VNINDEX,ACB,BCM,BID,BVH,CTG,FPT,GAS,GVR,HDB,HPG,MBB,MSN,MWG,PLX,POW,SAB,SHB,SSB,SSI,STB,TCB,TPB,VCB,VHM,VIB,VIC,VJC,VNM,VPB,VRE").split(",");
type C = { time: string; open: number; high: number; low: number; close: number; volume: number };
const q = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.max(0, Math.round(p * (b.length - 1))))] : NaN; };
const r4 = (x: number | null) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

async function main() {
  const hist = createElliottHistory({ dir });
  const rows: (LedgerRow & { template: string })[] = []; const bySym = new Map<string, C[]>(); const errors: Record<string, number> = {};
  const L = { steps: 0, activeFlips: 0, flipsByInvalidation: 0, rank1Flips: 0, covered: 0, ms: 0 };
  const proj: { kind: string; p25: number; p75: number; p10: number; p90: number; book: number; p50: number; at: string; real?: number }[] = [];
  const R = { tried: 0, rejected: 0 };
  for (const sym of SYMBOLS) {
    const res = await hist.get({ symbol: sym, tf: "D" });
    const c: C[] = res.rows.filter((x: [string]) => x[0] < CUTOFF).map((x: [string, number, number, number, number, number]) =>
      ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
    if (c.length < 600) continue;
    bySym.set(sym, c);
    let lib: WaveCount[] = []; let lastActive: string | null = null, lastRank1: string | null = null;
    const seenSc = new Set<string>(); const open = new Map<string, number>();
    const i0 = Math.max(300, c.findIndex((b) => b.time >= START));
    for (let t = i0; t < c.length; t += STEP) {
      const win = c.slice(0, t + 1), asOf = c[t].time;
      const t0 = performance.now();
      const m = buildElliottMap(win as never, { symbol: sym, prev: lib });
      L.ms += performance.now() - t0; L.steps++;
      if (m.error) { errors[sym] = (errors[sym] ?? 0) + 1; continue; }
      lib = m.counts;
      if (m.activeId) L.covered++;
      const rank1 = lib.find((x) => x.rank === 1)?.id ?? null;
      if (lastRank1 && rank1 && rank1 !== lastRank1) L.rank1Flips++;
      if (lastActive && m.activeId && m.activeId !== lastActive) {
        L.activeFlips++;
        if (lib.find((x) => x.id === lastActive)?.status === "invalidated") L.flipsByInvalidation++;
      }
      lastActive = m.activeId ?? lastActive; lastRank1 = rank1 ?? lastRank1;
      // Người dùng "theo dõi" cách đếm đang hiện: ghim nó (mô phỏng hành vi ghim của thư viện).
      lib = lib.map((x) => ({ ...x, pinned: x.id === m.activeId }));
      // S — kịch bản của mọi cách đếm còn hiệu lực
      for (const cnt of lib) {
        if (cnt.status === "invalidated" || cnt.status === "archived" || cnt.rank == null) continue;
        for (const sc of scenariosForCount(cnt, sym)) {
          const key = `${sc.template}|${sc.anchors.map((a) => a.time).join(",")}`;
          if (seenSc.has(key)) continue; seenSc.add(key);
          const lc = evaluateLifecycle(sc, c as never, asOf);
          const types = lc.events.map((e) => e.type);
          const outcome = types.includes("target1") ? "hit" : lc.triggerPrice != null && types.includes("invalidated") ? "miss" : null;
          rows.push({ symbol: sym, loggedAt: asOf, dir: sc.dir, triggerPrice: lc.triggerPrice, target1: sc.targets[0].price, invalidation: sc.invalidation.price, outcome, template: sc.template });
        }
      }
      // P + R — cách đếm đang theo dõi
      const act = lib.find((x) => x.id === m.activeId);
      if (act) for (const node of positionPath(act.structure)) {
        // ghi dải cho sóng đang chạy
        const spec = nextWaveSpec(node);
        if (spec?.running && spec.kind) {
          const key = `${sym}|${node.degree}|${node.pattern}|${node.start.time}|${spec.index}`;
          if (!open.has(key)) {
            const b = empiricalBands(spec.kind)!;
            open.set(key, proj.length);
            proj.push({ kind: spec.kind, p10: b.p10, p25: b.p25, p50: b.p50, p75: b.p75, p90: b.p90, book: b.book, at: asOf });
          }
          R.tried++; if (!projectStep(node, { kind: "ratio", ratio: empiricalBands(spec.kind)!.p50 }).ok) R.rejected++;
        }
        // sóng đã xong (đã có sóng kế) -> tỷ lệ thật
        // sóng cuối (5 / C / E) chỉ "xong" khi cả cấu trúc xong
        for (let k = 2; k < node.children.length + (node.complete ? 1 : 0); k++) {
          const key = `${sym}|${node.degree}|${node.pattern}|${node.start.time}|${k}`;
          const j = open.get(key);
          // chỉ ở bước SAU bước ghi dải, và sóng con đó đã xác nhận xong (tránh "tỷ lệ thật" = độ dài tạm thời cùng bước)
          if (j == null || proj[j].real != null || proj[j].at >= asOf || !node.children[k - 1].complete) continue;
          const sp = waveSpec(node, k);
          if (sp && sp.refLen > 0) proj[j].real = lenOf(sp.from, node.children[k - 1].end) / sp.refLen;
        }
      }
    }
    console.error(`${sym}: kịch bản ${rows.length}, dải ${proj.length}`);
  }
  const cov = (a: typeof proj) => {
    const d = a.filter((x) => x.real != null && x.real > 0);
    const inn = d.filter((x) => x.real! >= x.p25 && x.real! <= x.p75).length, inn2 = d.filter((x) => x.real! >= x.p10 && x.real! <= x.p90).length;
    const eB = d.map((x) => Math.abs(Math.log(x.real! / x.book))), eM = d.map((x) => Math.abs(Math.log(x.real! / x.p50)));
    return { recorded: a.length, closed: d.length, cover2575: r4(d.length ? inn / d.length : null), cover1090: r4(d.length ? inn2 / d.length : null),
      medAbsLnErrBook: r4(q(eB, 0.5)), medAbsLnErrP50: r4(q(eM, 0.5)) };
  };
  const sc = (f: (r: LedgerRow) => boolean) => { const s = scoreTwoBaselines(rows.filter(f), bySym as never, { from: START });
    return { random: Object.fromEntries(Object.entries(s.random).map(([k, v]) => [k, typeof v === "number" ? r4(v) : v])),
      placebo: Object.fromEntries(Object.entries(s.placebo).map(([k, v]) => [k, typeof v === "number" ? r4(v) : v])) }; };
  const byT: Record<string, unknown> = {};
  for (const tp of ["wave3", "wave5", "waveC", "triangleThrust", "afterImpulse", "afterCorrection"]) byT[tp] = sc((r) => (r as { template: string }).template === tp).random;
  const out = {
    measuredAt: new Date().toISOString().slice(0, 10), cutoff: CUTOFF, start: START, step: STEP, symbols: bySym.size, engineErrors: errors,
    L: { ...L, ms: undefined, msPerMap: r4(L.ms / L.steps), coverage: r4(L.covered / L.steps), activeFlipsPer100: r4((100 * L.activeFlips) / L.steps),
      rank1FlipsPer100: r4((100 * L.rank1Flips) / L.steps) },
    S: { logged: rows.length, all: sc(() => true), dev2016_2019: sc((r) => r.loggedAt < SPLIT), y2020_2024: sc((r) => r.loggedAt >= SPLIT), byTemplate: byT },
    P: { all: cov(proj), inSample2016_2019: cov(proj.filter((x) => x.at < SPLIT)), test2020_2024: cov(proj.filter((x) => x.at >= SPLIT)),
      byKind: Object.fromEntries(["W2/W1", "W3/W1", "W4/W3", "W5/W1", "B/A", "C/A"].map((k) => [k, cov(proj.filter((x) => x.kind === k && x.at >= SPLIT))])) },
    R: { ...R, rejectRate: r4(R.tried ? R.rejected / R.tried : null) },
  };
  console.log(JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
