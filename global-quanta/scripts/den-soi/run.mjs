// Chạy Đèn soi: node scripts/den-soi/run.mjs [--split=dev|test|all] [--v2]
import { buildCases, proseCases, docProse, score, sources, MUTATIONS } from "./bench.mjs";
import { auditNumbers as v1 } from "../../backend/src/market/catalystChat/numberAudit.js";
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z0-9]+)(?:=(.*))?$/.exec(a); return [m[1], m[2] ?? true]; }));
const auditors = { v1 };
if (args.v2) auditors.v2 = (await import("../../backend/src/market/catalystChat/numberAudit2.js")).auditNumbers;
const { dev, test } = sources();
const splits = args.split === "all" ? ["dev", "test"] : [args.split ?? "dev"];
const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
const out = {};
for (const sp of splits) {
  const cases = buildCases(sp === "dev" ? dev : test);
  const prose = sp === "dev" ? [...proseCases(), ...docProse("than-den")] : docProse("quant-models");
  out[sp] = {};
  console.log(`\n== ${sp.toUpperCase()}: ${cases.length} ca (${cases.filter((c) => c.kind === "faithful").length} câu đúng), ${prose.length} câu văn thật`);
  for (const [name, a] of Object.entries(auditors)) {
    const s = score(a, cases), p = score(a, prose);
    out[sp][name] = { ...s, prose: p };
    console.log(`${name}: lọt ${pct(s.missRate)} trên ${s.nFake} câu bịa | chặn nhầm câu đúng ${pct(s.falseBlock)} | chặn nhầm văn thật ${pct(p.falseBlock)} (${p.by.prose?.flagged ?? 0}/${p.by.prose?.n ?? 0})`);
    console.log("   " + MUTATIONS.map((m) => s.by[m] ? `${m}: lọt ${pct(1 - s.by[m].flagged / s.by[m].n)} (n=${s.by[m].n})` : `${m}: —`).join(" | "));
  }
}
if (args.json) (await import("node:fs")).writeFileSync(String(args.json), JSON.stringify(out, null, 1));
