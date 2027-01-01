import test from "node:test";
import assert from "node:assert/strict";
import { sessions } from "../src/market/patternFinder/sessions.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
import { recoverMarket } from "../src/market/patternFinder/recovery.js";
import { pack, unpack } from "../src/market/patternFinder/transfer.js";

const day = "2026-12-30",
  dates = sessions(["2026-09-01", day], day);
function fixture(codes, missing) {
  const bars = dates
    .filter((d) => !missing.includes(d))
    .map((date) => ({ date, open: 100000, high: 101000, low: 99000, close: 100000, volume: 30 }));
  return {
    benchBars: dates.map((date) => ({ date })),
    universe: codes.map((ticker) => ({ ticker, exchange: "HOSE" })),
    seriesOf: new Map(codes.map((c) => [c, bars])),
  };
}
test("Only confirmed transfers may skip the official two-session halt", () => {
  const halt = ["2026-12-24", "2026-12-25"];
  const q = { window: 63, logic: "all", where: "now", filters: [], preset: "up", mode: "original", min: 65 };
  const idx = indexMarket(fixture(["SHS", "FPT"], halt), day);
  const shs = idx.stocks.get("SHS");
  assert.equal(shs.exchangeAt("2026-12-23"), "HNX");
  assert.equal(shs.exchangeAt("2026-12-28"), "HOSE");
  assert.equal(search(idx, q).scanned, 1);
  assert.equal(search(indexMarket(fixture(["SHS"], [...halt, "2026-12-29"]), day), q).scanned, 0);
});
const gap = dates.at(-3);
const raw = fixture(["AAA"], [gap]);
const feed = dates.map((date) => ({
  date,
  code: "AAA",
  floor: "HOSE",
  adOpen: 100,
  adHigh: 101,
  adLow: 99,
  adClose: 100,
  nmVolume: 2300,
}));
test("Confirmed adjusted bar survives worker transport without changing source", async () => {
  const r = await recoverMarket(raw, day, async () => feed);
  assert.deepEqual(r.audit.added, ["AAA@" + gap]);
  const bar = unpack(await pack(r, day))
    .seriesOf.get("AAA")
    .at(-3);
  assert.equal(bar.fallback, true);
  assert.equal(bar.close, 100000);
  assert.equal(raw.seriesOf.get("AAA").length, dates.length - 1);
});
for (const [name, patch, field] of [
  ["zero trades", { nmVolume: 0 }, "zero"],
  ["wrong venue", { floor: "HNX" }, "unconfirmed"],
  ["bad anchor", { adClose: 95 }, "unconfirmed"],
  ["outage", null, "unavailable"],
])
  test("Reject " + name, async () => {
    const r = await recoverMarket(raw, day, async () => {
      if (!patch) throw Error("offline");
      return feed.map((x) => (x.date === (name === "bad anchor" ? dates.at(-4) : gap) ? { ...x, ...patch } : x));
    });
    assert.equal(r.audit[field].length, 1);
    assert.equal(r.seriesOf.get("AAA"), raw.seriesOf.get("AAA"));
  });
