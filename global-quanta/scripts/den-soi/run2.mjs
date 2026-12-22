// Chạy TEST2 đúng một lần: node scripts/den-soi/run2.mjs --json=<tệp>
import fs from "node:fs";
import { score, MUTATIONS } from "./bench.mjs";
import { test2Cases, test2Prose } from "./bench2.mjs";
import { auditNumbers as v1 } from "../../backend/src/market/catalystChat/numberAudit.js";
import { auditNumbers as v21 } from "../../backend/src/market/catalystChat/numberAudit2.js";
const W = (k, n) => { if (!n) return "—"; const p = k / n, z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return `${(100 * p).toFixed(1)}% [${(100 * Math.max(0, c - h)).toFixed(1)}; ${(100 * (c + h)).toFixed(1)}]`; };
const cases = test2Cases(), prose = test2Prose();
const out = {};
for (const [nm, a] of [["v1", v1], ["v2.1", v21]]) {
  const s = score(a, cases), p = score(a, prose);
  const nF = s.nFake, miss = Math.round(s.missRate * nF), fa = s.by.faithful, pr = p.by.prose ?? { n: 0, flagged: 0 };
  out[nm] = { ...s, prose: p };
  console.log(`${nm}: lọt ${W(miss, nF)} trên ${nF} | chặn nhầm ${W(fa.flagged, fa.n)} (${fa.flagged}/${fa.n}) | văn thật ${pr.flagged}/${pr.n}`);
  const src = {}; for (const c of cases) { const k = c.source; src[k] ??= { fa: 0, fb: 0, fk: 0, miss: 0 }; const f = a(c.text, c.sources, "").length > 0; if (c.kind === "faithful") { src[k].fa++; if (f) src[k].fb++; } else { src[k].fk++; if (!f) src[k].miss++; } }
  out[nm].bySource = src;
  console.log("   theo nguồn: " + Object.entries(src).map(([k, x]) => `${k} lọt ${x.miss}/${x.fk}, chặn nhầm ${x.fb}/${x.fa}`).join(" | "));
  console.log("   " + MUTATIONS.map((m) => s.by[m] ? `${m}: lọt ${(100 * (1 - s.by[m].flagged / s.by[m].n)).toFixed(1)}% (n=${s.by[m].n})` : `${m}: —`).join(" | "));
}
const a = out.v1, b = out["v2.1"];
const C1 = b.missRate <= a.missRate / 2, C2 = b.falseBlock <= a.falseBlock + 0.02, C3 = (b.prose.by.prose?.flagged ?? 0) / (b.prose.by.prose?.n || 1) <= 0.01;
console.log(`C1 ${C1 ? "đạt" : "TRƯỢT"} | C2 ${C2 ? "đạt" : "TRƯỢT"} | C3 ${C3 ? "đạt" : "TRƯỢT"} | C4 xem test`);
if (process.argv[2]?.startsWith("--json=")) fs.writeFileSync(process.argv[2].slice(7), JSON.stringify({ ...out, verdict: { C1, C2, C3 } }, null, 1));
