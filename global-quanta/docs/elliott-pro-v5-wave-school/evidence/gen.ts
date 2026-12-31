import fs from "node:fs";
import { buildElliottMap, nextWaveSpec, positionPath, pointsOf } from "V5";
import { audit, branches, channel, channelPoints, convergence, measurement } from "V51";
const [dir, out, syms] = process.argv.slice(2);
const KS = [1, 1.618, 2.618];
for (const sym of syms.split(",")) {
  const j = JSON.parse(fs.readFileSync(`${dir}/${sym}.json`, "utf8")); const c = j.bars; const cu = j.closeOnlyUntil;
  const daily = c.map((b: any) => ({ ...b, date: b.time })); const ix = new Map(c.map((b: any, i: number) => [b.time, i]));
  const atr: number[] = c.map((_: any, i: number) => { if (i < 21) return NaN; let s = 0; for (let k = i - 19; k <= i; k++) s += (Math.max(c[k].high, c[k-1].close) - Math.min(c[k].low, c[k-1].close)) / c[k-1].close; return s / 20; });
  const seen = new Set<string>(), opp: any[] = [], conv: any = {}, snaps: any[] = []; let err = 0, steps = 0, noAct = 0, audRej = 0, nodes = 0, broke = 0, nondet = 0;
  const errs: any = {}; const convKeys = new Set<string>(); const convRows: any[] = [];
  const i0 = Math.max(300, c.findIndex((b: any) => b.time >= "2016-01-01"));
  for (let t = i0; t < c.length; t += 5) {
    const win = c.slice(0, t + 1), asOf = c[t].time; steps++;
    const m = buildElliottMap(win, { symbol: sym });
    if (m.error) { err++; continue; }
    if (steps % 20 === 0) { const m2 = buildElliottMap(structuredClone(win), { symbol: sym }); if (JSON.stringify(m2.counts) !== JSON.stringify(m.counts)) nondet++; }
    const cnt = m.counts.find((x) => x.id === m.activeId); if (!cnt) { noAct++; continue; }
    const d = daily.slice(0, t + 1); const path = positionPath(cnt.structure); let ancBad = false;
    const snap: any = { t, id: cnt.id, n: [] };
    for (const node of path) {
      const pts = pointsOf(node); const fixed = node.children.map((ch, i) => ch.complete ? [i + 1, ch.end.time] : null).filter(Boolean);
      snap.n.push({ key: `${node.degree}|${node.pattern}|${node.start.time}`, fixed });
      const spec = nextWaveSpec(node); if (!spec) continue; nodes++;
      const a = audit(node, d, cu); if (a.errors.length) { ancBad = true; for (const e of a.errors) { const q = e.replace(/\d{4}-\d\d-\d\d/g, "D").slice(0, 60); errs[q] = (errs[q] ?? 0) + 1; } }
      // hội tụ: đếm mọi lần quan sát
      for (const log of [false, true]) for (const k of KS) for (const [tn, tick] of [["ui1", 1], ["atr", atr[t] * c[t].close]] as const) {
        const cv = convergence(cnt.structure, node, k, log, tick); const K = `${tn}|${log ? "log" : "lin"}|${k}`; conv[K] ??= { obs: 0, uniq: 0 };
        if (cv) { conv[K].obs++; const u = K + `${node.degree}|${node.start.time}|${spec.index}`; if (!convKeys.has(u)) { convKeys.add(u); conv[K].uniq++; } if (!ancBad) convRows.push({ t, K, key: `${node.degree}|${node.pattern}|${node.start.time}|${spec.index}` }); }
      }
      const tri = ["TR", "RTR", "ETR", "T3"].includes(node.pattern ?? "");
      const tok = node.kind === "motive" ? (spec.index === 3 ? "3" : spec.index === 5 ? "5" : null) : spec.index === 3 && !tri ? "C" : null;
      if (!tok) continue;
      const key = `${node.degree}|${node.pattern}|${node.start.time}|${spec.index}`; if (seen.has(key)) continue;
      if (ancBad) { audRej++; continue; }
      const f = ix.get(spec.from.time) as number; let bad = false, ext = spec.dir > 0 ? -Infinity : Infinity;
      for (let i = f + 1; i <= t; i++) { if (spec.dir > 0 ? c[i].low < spec.from.price : c[i].high > spec.from.price) bad = true; ext = spec.dir > 0 ? Math.max(ext, c[i].high) : Math.min(ext, c[i].low); }
      if (bad) { broke++; continue; }
      if (!node.children[spec.index - 2]?.complete) continue;
      seen.add(key);
      const T: any = {}; for (const log of [false, true]) for (const k of [...KS, ...KS.flatMap((q) => [0.85, 0.9, 1.1, 1.15].map((z) => +(q * z).toFixed(4)))]) T[(log ? "log" : "lin") + k] = measurement(node, k, log)?.price ?? null;
      const ch = (kind: string) => { const p = channelPoints(node, kind); if (p.length < 3) return null; const co = p.map((x) => ({ x: ix.get(x.time) as number, price: x.price })); const r = channel(co, false); if (!r) return null; const v = r(t, c[t].close); if (!v) return null;
        const v2 = r(t + 1, c[t].close); if (!v2) return null; return { lo: v.lo, hi: v.hi, slo: v2.lo - v.lo, q: v.q, locked: Math.max(...co.map((x) => x.x)) }; };
      opp.push({ sym, t, asOf, key, degree: node.degree, tok, pattern: node.pattern, running: spec.running, dir: spec.dir, from: spec.from.price, f, ext: Number.isFinite(ext) ? ext : null, atr: atr[t], T, base: ch("base"), final: ch("final"), pend: a.pending });
    }
    snaps.push(snap);
  }
  fs.writeFileSync(`${out}/${sym}.json`, JSON.stringify({ sym, steps, err, noAct, nodes, audRej, broke, nondet, errs, conv, convRows, opp, snaps }));
  console.log(sym, steps, "err", err, "opp", opp.length, "audRej", audRej, "nondet", nondet);
}
