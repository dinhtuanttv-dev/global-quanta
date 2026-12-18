// UX-r1: tải phiên ngày toàn thị trường (VNDirect, chỉ đọc) 2019-06-01 → 2024-12-31, mỗi phiên một tệp.
import fs from "node:fs";
const DIR = process.argv[2];
const H = { "User-Agent": "Mozilla/5.0", Accept: "application/json" };
const F = "code,date,floor,adOpen,adHigh,adLow,adClose,nmVolume,nmValue";
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(60_000) }); if (r.ok) return await r.json(); } catch {}
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error("fail " + url);
}
const idx = await get("https://api-finfo.vndirect.com.vn/v4/vnmarket_prices?sort=date&q=code:VNINDEX~date:gte:2019-06-01~date:lte:2024-12-31&size=3000&page=1");
const dates = idx.data.map((d) => d.date).sort();
fs.writeFileSync(`${DIR}/vnindex.json`, JSON.stringify(idx.data.map((d) => ({ date: d.date, open: d.open, high: d.high, low: d.low, close: d.close, volume: d.accumulatedVol ?? 0 })).sort((a, b) => a.date.localeCompare(b.date))));
console.log("phiên", dates.length, dates[0], dates[dates.length - 1]);
let done = 0;
const todo = dates.filter((d) => !fs.existsSync(`${DIR}/days/${d}.json`));
async function worker() {
  while (todo.length) {
    const d = todo.shift();
    const j = await get(`https://api-finfo.vndirect.com.vn/v4/stock_prices?q=date:${d}&size=5000&page=1&fields=${F}`);
    const rows = (j.data ?? []).filter((r) => /^[A-Z0-9]{3}$/.test(r.code)).map((r) => [r.code, r.floor, r.adOpen, r.adHigh, r.adLow, r.adClose, r.nmVolume, r.nmValue]);
    fs.writeFileSync(`${DIR}/days/${d}.json`, JSON.stringify(rows));
    if (++done % 100 === 0) console.log(done, d, rows.length);
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
console.log("xong", done);
