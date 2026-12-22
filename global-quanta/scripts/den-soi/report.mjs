import { buildCases, proseCases, docProse, score, sources } from "./bench.mjs";
import { auditNumbers as v1 } from "../../backend/src/market/catalystChat/numberAudit.js";
import { auditNumbers as v2 } from "../../backend/src/market/catalystChat/numberAudit2.js";
import { auditNumbers as v21 } from "./numberAudit21-thamdo.mjs";
const W = (k, n) => { if (!n) return "—"; const p = k / n, z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return `${(100 * p).toFixed(1)}% [${(100 * (c - h)).toFixed(1)}; ${(100 * (c + h)).toFixed(1)}]`; };
const { dev, test } = sources();
for (const [sp, g, pr] of [["DEV", dev, [...proseCases(), ...docProse("than-den")]], ["TEST", test, docProse("quant-models")]]) {
  const cs = buildCases(g);
  for (const [nm, a] of Object.entries({ v1, v2, "v2.1 (thăm dò)": v21 })) {
    const fl = cs.map((c) => ({ c, f: a(c.text, c.sources, "").length > 0 }));
    const fake = fl.filter((x) => x.c.kind !== "faithful"), fa = fl.filter((x) => x.c.kind === "faithful");
    const miss = fake.filter((x) => !x.f).length, fb = fa.filter((x) => x.f).length;
    const anch = fake.filter((x) => /M6|M7/.test(x.c.kind)), non = fake.filter((x) => !/M6|M7/.test(x.c.kind));
    const fam = (F) => { const z = fake.filter((x) => x.c.fam === F && x.c.kind === "M6_doi_truong"); return W(z.filter((x) => !x.f).length, z.length); };
    const prf = pr.filter((c) => a(c.text, c.sources, "").length > 0).length;
    console.log(`${sp} ${nm}: lọt ${W(miss, fake.length)} | chặn nhầm ${W(fb, fa.length)} (${fb}/${fa.length}) | văn thật ${prf}/${pr.length} | lọt nhóm cần neo ${W(anch.filter((x) => !x.f).length, anch.length)} | không cần neo ${W(non.filter((x) => !x.f).length, non.length)} | M6 nhãn khoá ${fam("K")} | M6 nhãn Việt ${fam("P")}`);
  }
}
