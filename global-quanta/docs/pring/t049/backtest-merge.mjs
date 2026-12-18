import fs from "node:fs";
const parts = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
const add = (k, f) => parts.reduce((s, p) => s + f(p[k]), 0);
const n = add("n", (x) => x), S9 = { m: add("S9", (x) => x.m), b: add("S9", (x) => x.b) }, S3 = { m: add("S3", (x) => x.m), b: add("S3", (x) => x.b) }, LL = { m: add("LL", (x) => x.m), b: add("LL", (x) => x.b) };
const SK = { m9: add("SK", (x) => x.m9), m3: add("SK", (x) => x.m3), ll: add("SK", (x) => x.ll) };
const ms = parts.flatMap((p) => p.ms).sort((a, b) => a - b); const rel = Array.from({ length: 10 }, (_, i) => ({ p: add("rel", (x) => x[i].p), y: add("rel", (x) => x[i].y), n: add("rel", (x) => x[i].n) }));
console.log(JSON.stringify({ symbols: add("syms", (x) => x), forecasts: n, fromMismatch: add("mism", (x) => x),
  vsBase: { brierSkill9: +(1 - S9.m / S9.b).toFixed(4), brierSkillDir: +(1 - S3.m / S3.b).toFixed(4), logLossGain: +((LL.b - LL.m) / n).toFixed(4) },
  vsBaseK: { brierSkill9: +(1 - S9.m / SK.m9).toFixed(4), brierSkillDir: +(1 - S3.m / SK.m3).toFixed(4), logLossGain: +((SK.ll - LL.m) / n).toFixed(4) },
  forming: { n: add("nForm", (x) => x), confirmedWithin20: +(add("formHit", (x) => x) / add("nForm", (x) => x)).toFixed(3) }, bullTrapSnapshots: add("nTrap", (x) => x),
  msP50: +ms[ms.length >> 1].toFixed(0), msP95: +ms[Math.floor(ms.length * 0.95)].toFixed(0) }, null, 1));
console.log("reliability P(bull) dự báo→thực:", rel.filter((r) => r.n).map((r) => `${(r.p / r.n).toFixed(2)}→${(r.y / r.n).toFixed(2)} (n${r.n})`).join("  "));
