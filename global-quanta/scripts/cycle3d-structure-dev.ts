// Chu kỳ 3D · lớp cấu trúc v1.2 — kiểm định trên tập DEV (2012–2020). KHÔNG đụng tập khóa (2025 →), không gọi mạng.
//   Lập báo cáo:   npx vite-node scripts/cycle3d-structure-dev.ts --data=DIR --index=VNINDEX.json [--labels=nhan.csv] [--out=out/c3d-structure-dev] [--symbols=A,B] [--shard=i/n]
//   Mẫu gán nhãn:  npx vite-node scripts/cycle3d-structure-dev.ts --data=DIR --index=VNINDEX.json --make-labels=10 [--out=…]
// DIR/d/<MÃ>.json cùng khuôn với cycle3d-dev-run.ts (backend/scripts/mtf3-fetch.mjs). Mọi nến cắt ở 2020-12-31 khi đọc; hàng rào
// assertNoLockData chặn lần nữa trong runStructureDevCheck. Tiêu chí: trúng góc ≥ 70%, kappa với nhãn người dùng ≥ 0,6.
import fs from "node:fs";
import path from "node:path";
import { cutoffOf } from "../src/lib/quant-core/cycle3d/validate/data";
import { analyzeStructure } from "../src/lib/quant-core/cycle3d/structure/engine";
import { labelTemplate, parseLabelsCsv, runStructureDevCheck, STAGES, type DevReport } from "../src/lib/quant-core/cycle3d/structure/devcheck";
import { STRUCTURE_VERSION } from "../src/lib/quant-core/cycle3d/structure/version";
import { assertNoLockData } from "../src/lib/quant-core/validation/periods";
import { dataHash, loadIndex, loadSymbol, need, opt, symbolList, writeJson } from "./cycle3d-lib";

const dataDir = need("data"), indexPath = need("index"), labelsPath = opt("labels");
const out = opt("out") ?? "out/c3d-structure-dev";
const cutoff = cutoffOf("dev")!;
const symbols = symbolList(dataDir);
const log = (s: string) => console.log(`[c3d cấu trúc dev] ${s}`);

const index = loadIndex(indexPath, cutoff);
assertNoLockData(index.map((b) => b.date), "VN-Index");
const universe = symbols.map((ma) => ({ symbol: ma, bars: loadSymbol(dataDir, ma, cutoff) })).filter((u) => u.bars.length >= 300);
log(`${universe.length}/${symbols.length} mã đủ ≥ 300 phiên, VN-Index ${index.length} phiên`);

const makeLabels = opt("make-labels");
if (makeLabels) {
  const per = Math.max(1, Number(makeLabels) || 10);
  const weeks: Record<string, string[]> = {};
  for (const u of universe) weeks[u.symbol] = analyzeStructure({ symbol: u.symbol, bars: u.bars, index }).weeks.filter((w) => w.closed).map((w) => w.date);
  const f = path.join(out, "nhan-mau.csv");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(f, labelTemplate(weeks, per));
  log(`đã ghi ${f}: điền cột stage (1, 2, 3 hoặc 4) bằng mắt trên biểu đồ tuần, KHÔNG xem kết quả mô hình, rồi chạy lại với --labels=`);
  process.exit(0);
}

const labels = labelsPath ? parseLabelsCsv(fs.readFileSync(labelsPath, "utf8")) : undefined;
if (labelsPath) log(`${labels!.length} nhãn đọc từ ${labelsPath}`);
const t0 = Date.now();
const report = runStructureDevCheck(universe, index, { labels });
const pct = (x: number) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "—");
const num = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");

const meta = { version: STRUCTURE_VERSION, ranAt: new Date().toISOString(), seconds: (Date.now() - t0) / 1000, data: dataHash(dataDir, universe.map((u) => u.symbol), indexPath) };
writeJson(path.join(out, "bao-cao.json"), { ...meta, ...report });

function md(r: DevReport): string {
  const L: string[] = [];
  L.push(`# Kiểm định lớp cấu trúc chu kỳ 3D trên tập dev`, "", `Bằng chứng: ${r.evidence}. Khoảng chấm ${r.range.from} → ${r.range.to}. ${r.symbols} mã, ${r.weeks} tuần. Phiên bản ${meta.version}.`, "");
  L.push(`**Kết luận: ${r.verdict}**${r.reasons.length ? ` (${r.reasons.join("; ")})` : ""}`, "");
  L.push(`## Trúng góc (cần ≥ 70%)`, "", `Toàn bộ: ${pct(r.hitRate.rate)} trên ${r.hitRate.n} tuần.`, "", "| Giai đoạn | Số tuần | Trúng góc |", "|---|---|---|");
  for (const s of STAGES) L.push(`| ${s} | ${r.hitRate.byStage[s].n} | ${pct(r.hitRate.byStage[s].rate)} |`);
  L.push("", `## Độ khớp với nhãn người dùng (cần kappa ≥ 0,6)`, "", r.kappa ? `Kappa ${num(r.kappa.value, 3)} trên ${r.kappa.n} tuần; ${r.kappa.missing} nhãn không khớp được tuần nào của mô hình.` : "Chưa có nhãn.", "");
  L.push(`## Độ ổn định`, "", `${num(r.stability.changesPerYear)} lần đổi giai đoạn mỗi năm; trung vị độ dài một đoạn ${num(r.stability.medianRunWeeks, 1)} tuần; ${pct(r.stability.jumpShare)} tuần có bước nhảy; ${pct(r.stability.fallbackShare)} tuần không quy tắc pha con nào khớp đủ.`, "");
  L.push(`## Lợi suất 13 tuần tới theo giai đoạn`, "", "| Giai đoạn | n | TB thô | Trung vị thô | Tỉ lệ dương | TB vượt rổ |", "|---|---|---|---|---|---|");
  for (const s of STAGES) { const f = r.forward[s]; L.push(`| ${s} | ${f.raw.n} | ${pct(f.raw.mean)} | ${pct(f.raw.median)} | ${pct(f.raw.upShare)} | ${pct(f.excess.mean)} |`); }
  L.push("", `## Ma trận chuyển 13 tuần`, "", "| Từ \\ sang | " + ["1", "2", "3", "4", "D"].join(" | ") + " |", "|---|---|---|---|---|---|");
  for (const a of ["1", "2", "3", "4"]) L.push(`| ${a} | ${["1", "2", "3", "4", "D"].map((b) => pct(r.transitions[a]?.[b] ?? NaN)).join(" | ")} |`);
  L.push("", "Chưa chạm tập khóa. Kết quả trên tập dev không phải bằng chứng ngoài mẫu.");
  return L.join("\n") + "\n";
}
fs.writeFileSync(path.join(out, "bao-cao.md"), md(report));
log(`kết luận ${report.verdict}; trúng góc ${pct(report.hitRate.rate)}; kappa ${report.kappa ? num(report.kappa.value, 3) : "—"}; ghi ${out}/bao-cao.{json,md}`);
