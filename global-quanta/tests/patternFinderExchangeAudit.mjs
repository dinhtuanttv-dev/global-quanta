import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { sessions } from "../backend/src/market/patternFinder/sessions.js";
const file = process.argv[2];
assert.match(file, /^tests\/pf-market-2026-12-30-\d+\.log$/);
const [head, index, ...rows] = (await readFile(file, "utf8")).trim().split("\n").map(JSON.parse);
const codes = new Set(head.universe.map((u) => u.ticker));
const api = "https://api-finfo.vndirect.com.vn/v4/stock_prices";
async function get(q) {
  let err;
  for (let retry = 0; retry < 2; retry++)
    try {
      const r = await fetch(api + "?sort=code:asc&size=2000&q=" + q, { signal: AbortSignal.timeout(30000) });
      assert.ok(r.ok, String(r.status));
      const { data, totalElements } = await r.json();
      assert.equal(data.length, totalElements);
      return data
        .filter((x) => codes.has(x.code))
        .map(
          ({
            code,
            date,
            floor,
            open,
            high,
            low,
            close,
            adClose,
            adOpen,
            adHigh,
            adLow,
            nmVolume,
            nmValue,
            ptVolume,
          }) => ({
            code,
            date,
            floor,
            open,
            high,
            low,
            close,
            adClose,
            adOpen,
            adHigh,
            adLow,
            nmVolume,
            nmValue,
            ptVolume,
          }),
        );
    } catch (e) {
      err = e;
    }
  throw err;
}
const before = await get("date:2026-12-23"),
  after = await get("date:" + head.day);
const old = new Map(before.map((x) => [x.code, x.floor])),
  current = new Map(after.map((x) => [x.code, x.floor]));
const moved = after.filter((x) => x.floor === "HOSE" && old.get(x.code) === "HNX").map((x) => x.code);
console.log(
  "EXCHANGE",
  before.length,
  after.length,
  moved.length,
  head.universe.filter((u) => current.get(u.ticker) !== u.exchange).map((u) => u.ticker),
);
console.log("MOVED", moved.join(","));
const dates = sessions(
  index.bars.map((b) => b.date),
  head.day,
).slice(-252);
const checks = [];
for (const item of rows.filter((r) => r.ticker)) {
  const seen = new Set(item.bars.map((b) => b.date));
  const missing = dates.filter(
    (d) =>
      d >= item.bars[0].date &&
      !seen.has(d) &&
      !(moved.includes(item.ticker) && ["2026-12-24", "2026-12-25"].includes(d)),
  );
  if (!missing.length) continue;
  assert.match(item.ticker, /^[A-Z][A-Z0-9]{2}$/);
  const other = await get("code:" + item.ticker + "~date:gte:2025-12-01~date:lte:" + head.day);
  const found = other.filter((x) => x.code === item.ticker && missing.includes(x.date));
  console.log(
    item.ticker,
    missing.length,
    found.length,
    found.filter((x) => x.nmVolume === 0).length,
    "matched",
    found
      .filter((x) => x.nmVolume > 0)
      .map((x) => x.date)
      .slice(0, 5),
  );
  checks.push({ code: item.ticker, missing, found, other });
}
await writeFile("tests/pf-controls-" + head.day + ".log", JSON.stringify({ before, after, checks }));
