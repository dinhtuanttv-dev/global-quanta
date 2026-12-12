// cycle3d v1.3 · giai đoạn B → C — lập tệp đăng ký trước sau khi core/selected.json đã chép từ selected.candidate.json và đã COMMIT.
//   npx vite-node scripts/cycle3d-prereg.ts --data=DIR [--dev-report=out/c3d-dev/dev-report.json] [--out=docs/cycle3d/prereg-c3d-1.3.0.json]
// Từ chối nếu: cây git chưa sạch, còn khóa TẠM, hoặc tệp đích đã có (đăng ký trước chỉ lập một lần cho mỗi phiên bản quy tắc).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION } from "../src/lib/quant-core/cycle3d/core/config";
import { buildPrereg } from "../src/lib/quant-core/cycle3d/validate/prereg";
import { need, opt, readJson, sha256File, symbolList, writeJson } from "./cycle3d-lib";

const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).trim();
const dirty = git("status", "--porcelain");
if (dirty) { console.error("Cây làm việc chưa sạch: commit core/selected.json và mọi thay đổi trước khi lập đăng ký trước.\n" + dirty); process.exit(1); }
const specCommit = git("rev-parse", "HEAD");
const outPath = opt("out") ?? `docs/cycle3d/prereg-${CYCLE3D_RULE_VERSION}.json`;
if (fs.existsSync(outPath)) { console.error(`${outPath} đã có. Đăng ký trước chỉ lập một lần; muốn đổi phải tăng phiên bản quy tắc.`); process.exit(1); }

const selPath = path.join("src/lib/quant-core/cycle3d/core/selected.json");
const devReport = opt("dev-report");
const dataDir = need("data");
const syms = symbolList(dataDir);
type Mde = { nLockExpected: number | null; mde: number | null; overOnePct: boolean | null };
const mde: Record<string, Mde> = {};
if (devReport) {
  const r = readJson<{ hypotheses: Record<string, { mde?: Mde }> }>(devReport);
  for (const [k, v] of Object.entries(r.hypotheses ?? {})) if (v?.mde) mde[k] = v.mde;
}
const p = buildPrereg({
  cfg: CYCLE3D_CONFIG, specCommit, selectedSha256: sha256File(selPath), devReportSha256: devReport ? sha256File(devReport) : null,
  mde, universe: { count: syms.length, listSha256: createHash("sha256").update(syms.join("\n")).digest("hex") }, createdAt: new Date().toISOString(),
});
writeJson(outPath, p);
console.log(`đã ghi ${outPath} (sha256 ${p.sha256}). Commit tệp này TRƯỚC khi lập tệp khóa.`);
for (const [k, v] of Object.entries(mde)) if (v.overOnePct) console.log(`  ${k}: MDE ${(v.mde! * 100).toFixed(2)}% > 1% — KHÔNG ĐẠT trên tập khóa sẽ không loại trừ được hiệu ứng nhỏ (ghi rõ khi báo cáo).`);
