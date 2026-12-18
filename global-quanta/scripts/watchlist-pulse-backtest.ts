// C6 · backtest ngôi sao Danh mục (lực và độ bền) trước khi bật cờ watchlistPulse.
//   1) Tải dữ liệu (nơi gọi được Gateway):  node backend/scripts/watchlist-pulse-fetch.mjs out/watchlist-pulse/data
//   2) Chạy:                                  npx vite-node scripts/watchlist-pulse-backtest.ts --data=out/watchlist-pulse/data
// Đọc ngưỡng từ docs/watchlist-pulse/prereg-wp-1.0.0.json (phải đã commit, phải trùng PULSE_CFG trong code).
// Ghi out/watchlist-pulse/report-wp-1.0.0.json và .md. Không sửa ngưỡng rồi chạy lại trên cùng 60 phiên kiểm tra:
// muốn đổi ngưỡng thì lập tệp đăng ký trước mới (phiên bản mới).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { assertPreregMatches, evaluate, reportMarkdown, runReplay, type Prereg, type SymbolData } from '../src/lib/watchlistPulseBacktest';

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const dataDir = arg('data');
const preregPath = arg('prereg') ?? 'docs/watchlist-pulse/prereg-wp-1.0.0.json';
const outDir = arg('out') ?? 'out/watchlist-pulse';
if (!dataDir) { console.error('Cách dùng: npx vite-node scripts/watchlist-pulse-backtest.ts --data=DIR'); process.exit(2); }

const tracked = (p: string) => { try { execFileSync('git', ['ls-files', '--error-unmatch', p], { stdio: 'ignore' }); return true; } catch { return false; } };
if (!tracked(preregPath)) { console.error(`${preregPath} chưa được commit: ngưỡng phải ghi trước khi chạy`); process.exit(1); }
const prereg = JSON.parse(fs.readFileSync(preregPath, 'utf8')) as Prereg;
assertPreregMatches(prereg);

const files = fs.readdirSync(dataDir).filter((f) => /^[A-Z0-9]{3}\.json$/.test(f)).sort();
if (!files.length) { console.error(`không có tệp mã nào trong ${dataDir}`); process.exit(1); }
const hash = createHash('sha256');
const data: SymbolData[] = files.map((f) => {
  const text = fs.readFileSync(path.join(dataDir, f), 'utf8');
  hash.update(text);
  return JSON.parse(text) as SymbolData;
});
console.error(`${data.length} mã, chạy lại từng phút...`);
let n = 0;
const { dates, results } = runReplay(data, prereg, { onProgress: (d) => { if (++n % 10 === 0) console.error(`  ${n} phiên (tới ${d})`); } });
const report = { ...evaluate(results, dates, prereg), dataSha256: hash.digest('hex'), symbols: data.length, ranAt: new Date().toISOString() };
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `report-${prereg.id}.json`), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(outDir, `report-${prereg.id}.md`), reportMarkdown(report) + `\n\nDữ liệu: ${data.length} mã, sha256 ${report.dataSha256}.\n`);
console.log(JSON.stringify({ verdict: report.verdict, reasons: report.reasons, ci: report.ci, test: report.test.q1[report.horizon], targets: report.targets }));
