// NEN4 (T-261). Dùng: node scripts/nen4.mjs <gq-research> --run <report.json>. Một lần. Chỉ dữ liệu tới 31/12/2020.
import fs from "node:fs";
import { P3, prepareStock } from "../src/market/structure/maR3.js";
import { EZ } from "../src/market/structure/emaZones.js";
import { N4, collect, analyse, money } from "../src/market/structure/nen4.js";
import { buildSteps } from "../src/market/vendor/quantCore.mjs";

const [root, mode, out] = process.argv.slice(2);
if (!root || mode !== "--run" || !out) throw new Error("Dùng: <gq-research> --run <report.json>");
const LOCK = `${root}/nen4.run.lock`;
if (fs.existsSync(LOCK) || fs.existsSync(out)) throw new Error("NEN4 đã chạy: chỉ một lần");
const vni = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/VNINDEX.json`)).filter((r) => r[0] >= "2013-01-01" && r[0] <= P3.devEnd);
const dates = vni.map((r) => r[0]), cal = new Map(dates.map((d, i) => [d, i])), index = vni.map((r) => r[4]);
const stocks = [];
for (const f of fs.readdirSync(`${root}/pit-ohlc/px`).sort()) {
  const px = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/px/${f}`)), raw = JSON.parse(fs.readFileSync(`${root}/pa-ohlcv/raw/${f}`));
  const s = prepareStock(f.replace(/\.json$/, ""), px, new Map(raw.filter((r) => r[0] <= P3.devEnd).map((r) => [r[0], r])), cal);
  if (s.n >= P3.minSessions) stocks.push(s);
}
// thang 4 bước đúng mã đang chạy; volume quy đổi để giá trị giao dịch = GTGD thật
const BAND = { HOSE: 0.07, HNX: 0.1 };
const chainsOf = (s) => {
  const bars = s.c.map((c, i) => ({ date: dates[s.d[i]], open: s.o[i], high: s.h[i], low: s.l[i], close: c, volume: s.value[i] / c })), at = new Map(bars.map((b, i) => [b.date, BAND[s.ex[i]] ?? 0.15]));
  const doc = buildSteps(bars, { limit: (d) => at.get(d) ?? 0.15 });
  const pos = new Map(bars.map((b, i) => [b.date, i])), m = (k) => pos.get(doc.dates[k]);
  return doc.chains.map((c) => ({ ...c, start: m(c.start), end: m(c.end), at: c.at.map(m) }));
};
fs.writeFileSync(LOCK, new Date().toISOString(), { flag: "wx" });
const { events, funnel } = collect(stocks, dates, index);
const report = { study: "NEN4", runAt: new Date().toISOString(), params: N4, stocks: stocks.length, funnel, phaLai: analyse(events, { days: dates.length, split: dates.findIndex((d) => d >= EZ.split) }), chiaTien: money(stocks, dates, chainsOf) };
fs.writeFileSync(out, JSON.stringify(report, null, 1), { flag: "wx" });
console.log(report.phaLai.pick, report.phaLai.verdict, "|", report.chiaTien.n, report.chiaTien.verdict);
