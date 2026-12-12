// cycle3d v1.3 · giai đoạn C — tập khóa (2025-01-01 →), MỘT lần cho mỗi phiên bản quy tắc. KHÔNG chạy khi chưa có đăng ký trước đã commit.
//   Bước 1 (đóng băng):  npx vite-node scripts/cycle3d-lock-run.ts --create --data=DIR --index=VNINDEX.json --regime=regime.json --lock-end=YYYY-MM-DD
//   Bước 2 (chạy):       npx vite-node scripts/cycle3d-lock-run.ts --run    --data=DIR --index=VNINDEX.json --regime=regime.json
// Tệp: docs/cycle3d/prereg-c3d-1.3.0.json (đọc), docs/cycle3d/lock-c3d-1.3.0.json (ghi), out/c3d-lock/lock-report.json,
//      src/lib/quant-core/validation/runs-c3d.json (thêm dòng phán quyết — commit sau khi xem).
// Không có nhánh "chỉnh rồi chạy lại": lỗi giữa chừng thì sửa mã, tăng phiên bản quy tắc, lập đăng ký trước mới.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { analyzeCong0 } from "../src/lib/quant-core/cong0";
import { indexMap } from "../src/lib/quant-core/cong0/gate1/execution";
import { CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION } from "../src/lib/quant-core/cycle3d/core/config";
import { collectSymbol, type SymbolCollect } from "../src/lib/quant-core/cycle3d/validate/collect";
import { eventRangeOf } from "../src/lib/quant-core/cycle3d/validate/data";
import { lockVerdicts } from "../src/lib/quant-core/cycle3d/validate/evaluate";
import { assertLock13Runnable, createLock13, markLock13Run, type Lock13 } from "../src/lib/quant-core/cycle3d/validate/lock13";
import { buildPanel, consensusRows } from "../src/lib/quant-core/cycle3d/validate/panel";
import type { Prereg } from "../src/lib/quant-core/cycle3d/validate/prereg";
import { regimeByDate } from "../src/lib/quant-core/phaseCore/market";
import { parseRunsFile } from "../src/lib/quant-core/validation/registry";
import { dataHash, flag, loadIndex, loadRegime, loadSymbol, need, opt, readJson, symbolList, writeJson } from "./cycle3d-lib";

const V = CYCLE3D_RULE_VERSION;
const preregPath = opt("prereg") ?? `docs/cycle3d/prereg-${V}.json`, lockPath = opt("lock") ?? `docs/cycle3d/lock-${V}.json`;
const runsPath = "src/lib/quant-core/validation/runs-c3d.json";
const dataDir = need("data"), indexPath = need("index"), regimePath = opt("regime");
if (!fs.existsSync(preregPath)) { console.error(`chưa có ${preregPath}: lập đăng ký trước (cycle3d-prereg.ts) và commit trước`); process.exit(1); }
const prereg = readJson<Prereg>(preregPath);
if (CYCLE3D_CONFIG.tam.length) { console.error(`còn khóa TẠM: ${CYCLE3D_CONFIG.tam.join(", ")}`); process.exit(1); }
if (opt("shard")) { console.error("tập khóa chạy một lần trên toàn rổ, không chia mảnh"); process.exit(2); }
const tracked = (p: string) => { try { execFileSync("git", ["ls-files", "--error-unmatch", p], { stdio: "ignore" }); return true; } catch { return false; } };
if (!tracked(preregPath)) { console.error(`${preregPath} chưa được commit`); process.exit(1); }
const symbols = symbolList(dataDir);
const dh = dataHash(dataDir, symbols, indexPath, regimePath);

if (flag("create")) {
  if (fs.existsSync(lockPath)) { console.error(`${lockPath} đã có`); process.exit(1); }
  const lock = createLock13(prereg, CYCLE3D_CONFIG, need("lock-end"), dh, new Date().toISOString());
  writeJson(lockPath, lock);
  console.log(`đã đóng băng ${lockPath}. Commit tệp này rồi chạy --run.`);
  process.exit(0);
}
if (!flag("run")) { console.error("chọn --create hoặc --run"); process.exit(2); }

const lock = readJson<Lock13>(lockPath);
if (!tracked(lockPath)) { console.error(`${lockPath} chưa được commit`); process.exit(1); }
assertLock13Runnable(lock, prereg, CYCLE3D_CONFIG, dh);
// Đánh dấu ĐÃ CHẠY trước khi tính: lỗi giữa chừng không cho phép chạy lại cùng phiên bản.
writeJson(lockPath, markLock13Run(lock, new Date().toISOString()));

const cfg = CYCLE3D_CONFIG, range = { from: eventRangeOf("lock").from, to: lock.lockEnd };
const index = loadIndex(indexPath, lock.lockEnd), idx = indexMap(index), calendar = index.map((b) => b.date);
const marketRegime = regimeByDate(index.map((b) => ({ date: b.date, close: b.close })));
const regime = loadRegime(regimePath);
const cols: SymbolCollect[] = [];
symbols.forEach((ma, k) => {
  const d = loadSymbol(dataDir, ma, lock.lockEnd);
  if (d.length < 300) return;
  const c0 = analyzeCong0(d, { ma });
  // Chỉ dựng bảng từ 2024-01-01 (đủ khởi động bộ đếm LỆCH NHIỀU 52 tuần) — chỉ báo vẫn tính trên toàn chuỗi.
  const panel = buildPanel(ma, d, c0, cfg, { from: "2024-01-01", cutoff: lock.lockEnd });
  cols.push(collectSymbol(ma, d, c0, consensusRows(panel, cfg.groups, cfg), idx, { range, regime, seed: 20261212, ent: cfg.entry ?? null }));
  if ((k + 1) % 25 === 0) console.log(`[c3d lock] ${k + 1}/${symbols.length}`);
});
const verdicts = lockVerdicts(cols, { calendar, marketRegime, seed: 20261212, reps: 2000, halfDate: new Date((Date.parse(range.from) + Date.parse(range.to)) / 2).toISOString().slice(0, 10), lockStart: range.from });
const now = new Date().toISOString().slice(0, 10);
writeJson(path.join("out/c3d-lock", "lock-report.json"), { ruleVersion: V, preregSha256: prereg.sha256, dataHash: dh, range, symbols: cols.length, verdicts });
const runsFile = readJson<{ ruleVersion: string; note?: string; runs: unknown[] }>(runsPath);
const rows = verdicts.map((v) => ({ id: v.id, date: now, dataset: "lock", verdict: v.verdict, universe: cols.length, specCommit: prereg.specCommit, p: v.p, summary: v.summary, source: `out/c3d-lock/lock-report.json (${V})` }));
const next = { ...runsFile, runs: [...runsFile.runs, ...rows] };
parseRunsFile(next as never); // kiểm khuôn trước khi ghi
writeJson(runsPath, next);
for (const v of verdicts) console.log(`${v.id.padEnd(14)} ${v.verdict.padEnd(15)} ${v.summary}`);
console.log(`đã ghi lock-report.json và thêm ${rows.length} dòng vào ${runsPath}. Xem lại rồi commit cùng ${lockPath}.`);
