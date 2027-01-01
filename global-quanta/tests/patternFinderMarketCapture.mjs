// Read-only public market feed. No account, cookies, keys, or remote writes.
// Log is deliberately excluded from version control. Only price fields and provenance.
import { appendFile, writeFile, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { lastCompletedSessionDate } from "../backend/src/market/calendar.js";
import assert from "node:assert/strict";
const base = "https://gateway-production-1da0.up.railway.app/api/market/";
async function read(path) {
  for (let n = 0; n < 2; n++) {
    const r = await fetch(base + path, { redirect: "error", signal: AbortSignal.timeout(65000) });
    if (r.status === 429) throw Error("rate-limited");
    if (!r.ok && r.status >= 500 && !n) {
      await sleep(1800);
      continue;
    }
    if (!r.ok) throw Error("HTTP " + r.status);
    return r.json();
  }
}
const day = lastCompletedSessionDate();
const { tickers } = await read("scanner/universe");
const universe = tickers.map(({ ticker, exchange, sector, name }) => ({ ticker, exchange, sector, name }));
assert.ok(universe.length > 0 && universe.length <= 500);
assert.equal(new Set(universe.map((u) => u.ticker)).size, universe.length);
assert.ok(universe.every((u) => /^[A-Z][A-Z0-9]{2}$/.test(u.ticker)));
const previous = process.argv[2];
const seen = new Map();
if (previous) {
  assert.match(previous, /^tests\/pf-market-\d{4}-\d{2}-\d{2}-\d+\.log$/);
  const [header, ...rows] = (await readFile(previous, "utf8")).trim().split("\n").map(JSON.parse);
  assert.equal(header.day, day);
  assert.deepEqual(
    header.universe.map((u) => u.ticker),
    universe.map((u) => u.ticker),
  );
  for (const r of rows)
    if (
      r.ticker &&
      !r.error &&
      r.basis === "ADJUSTED_CUMULATIVE" &&
      !r.stale &&
      r.asOf === day &&
      r.bars?.at(-1)?.date === day
    )
      seen.set(r.ticker, r);
}
const file = "tests/pf-market-" + day + "-" + Date.now() + ".log";
await writeFile(file, JSON.stringify({ day, base, universe, started: new Date(), previous }) + "\n", {
  flag: "wx",
});
console.log(file, universe.length);
const record = async (ticker) => {
  const r = await read("ta-series?ticker=" + ticker + "&range=5y&limit=760");
  assert.equal(r.ticker ?? r.symbol, ticker);
  const bars = r.bars.map(({ date, open, high, low, close, volume, value, partial }) => ({
    date,
    open,
    high,
    low,
    close,
    volume,
    value,
    partial,
  }));
  return {
    ticker,
    basis: r.priceBasis,
    source: r.provenance?.source,
    asOf: r.provenance?.asOf,
    stale: r.provenance?.isStale === true || r.provenance?.stale === true,
    warnings: r.warnings?.length ?? 0,
    repairs: r.gapRepairs?.length ?? 0,
    bars,
  };
};
const bench = await record("VNINDEX");
assert.equal(bench.basis, "INDEX_POINTS");
assert.ok(bench.bars.some((b) => b.date === day && !b.partial));
await appendFile(file, JSON.stringify(bench) + "\n");
let errors = 0;
for (let i = 0; i < universe.length; i++) {
  const { ticker } = universe[i];
  let item;
  try {
    item = seen.get(ticker) ?? (await record(ticker));
  } catch (e) {
    if (e.message === "rate-limited" || ++errors >= 8) throw e;
    console.warn("Skipped", ticker, e.message.slice(0, 55));
    item = { ticker, error: true };
  }
  await appendFile(file, JSON.stringify(item) + "\n");
  if ((i + 1) % 40 === 0) console.log(i + 1, "received", new Date().toISOString());
  if (!seen.has(ticker)) await sleep(180);
}
const controls = [];
for (const ticker of ["FPT", "MBB", "VIC", "TCX"]) {
  const r = await read("ohlcv?ticker=" + ticker + "&limit=5");
  const { date, close, volume } = r.bars.at(-1);
  controls.push({ ticker, date, close, volume, basis: r.priceBasis });
}
await appendFile(file, JSON.stringify({ finished: new Date(), errors, controls }) + "\n");
console.log("Complete", errors, "errors");
