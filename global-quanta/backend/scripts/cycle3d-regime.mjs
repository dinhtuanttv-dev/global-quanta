// cycle3d v1.3 · nhãn bộ lọc chế độ HMM cho H-REG-1 — cùng HMM của buildMarketIntel (marketIntel.js: hmmFeatures + walkForwardHmm,
// minTrain 250, fit lại mỗi 20 phiên, chỉ lọc thuận nên mỗi ngày chỉ dùng dữ liệu tới ngày đó). Không gọi mạng, không ghi DB.
//   node scripts/cycle3d-regime.mjs <VNINDEX.json> <out/regime.json> [--to=YYYY-MM-DD]
// Vào: { bars: [[date, o, h, l, c, …]] } hoặc [{date, close}]. Ra: { source, params, labels: { "YYYY-MM-DD": "GIU" | "BO" } }.
// Quy tắc: BO nếu trạng thái có xác suất lớn nhất là "Giảm" (chỉ số 0), ngược lại GIU; ngày chưa đủ 250 phiên học thì bỏ trống.
// Trước khi dùng cho tập khóa, đối chiếu tham số với cấu hình T3 đang chạy (research/marketIntel.js) và ghi vào tệp đăng ký trước.
import fs from "node:fs";
import path from "node:path";
import { hmmFeatures, walkForwardHmm } from "../src/market/research/marketIntel.js";

const [inPath, outPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const to = process.argv.find((a) => a.startsWith("--to="))?.slice(5) ?? null;
if (!inPath || !outPath) { console.error("Cách dùng: node scripts/cycle3d-regime.mjs <VNINDEX.json> <out.json> [--to=YYYY-MM-DD]"); process.exit(1); }
const raw = JSON.parse(fs.readFileSync(inPath, "utf8"));
const rows = (Array.isArray(raw) ? raw : raw.bars ?? [])
  .map((r) => (Array.isArray(r) ? { date: String(r[0]).slice(0, 10), close: Number(r[4]) } : { date: String(r.date).slice(0, 10), close: Number(r.close) }))
  .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.close > 0 && (!to || r.date <= to))
  .sort((a, b) => a.date.localeCompare(b.date))
  .filter((r, i, a) => i === 0 || r.date !== a[i - 1].date);
const params = { minTrain: 250, refit: 20, iters: 50 };
const { probs } = walkForwardHmm(hmmFeatures(rows.map((r) => r.close)), params);
const labels = {};
let giu = 0, bo = 0;
rows.forEach((r, i) => {
  const p = probs[i];
  if (!p) return;
  const k = p.indexOf(Math.max(...p));
  labels[r.date] = k === 0 ? "BO" : "GIU";
  if (k === 0) bo++; else giu++;
});
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({ source: "backend/src/market/research/marketIntel.js walkForwardHmm", params, to, labels }, null, 1));
console.log(`đã ghi ${outPath}: ${giu} ngày GIU, ${bo} ngày BO, ${rows.length - giu - bo} ngày chưa đủ dữ liệu học`);
