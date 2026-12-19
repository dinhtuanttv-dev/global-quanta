// T-066 PR0b: một lần nạp chuỗi cho Insight + patternDetail trong cùng một yêu cầu.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { onceSeries } from "../src/market/strategies/onceSeries.js";
import { createTimer } from "../src/market/serverTiming.js";

test("onceSeries: nhiều nơi gọi chung -> prepare và loadSeries chỉ chạy MỘT lần, cùng kết quả", async () => {
  let prepares = 0, loads = 0;
  const get = onceSeries(async () => { prepares++; await new Promise((r) => setTimeout(r, 5)); return async (sym) => { loads++; return { sym, bars: [1, 2, 3] }; }; }, "VIC");
  const [a, b, c] = await Promise.all([get(), get(), get()]);
  assert.equal(prepares, 1); assert.equal(loads, 1);
  assert.equal(a, b); assert.equal(b, c);
  assert.equal(await get(), a, "gọi muộn vẫn dùng lại");
});

test("onceSeries: mỗi yêu cầu có bộ riêng, KHÔNG đệm giữa các yêu cầu", async () => {
  let prepares = 0;
  const make = () => onceSeries(async () => { prepares++; return async () => ({}); }, "HPG");
  await make()(); await make()();
  assert.equal(prepares, 2);
});

test("onceSeries: lỗi được chia sẻ trong cùng yêu cầu (không nạp lại giữa chừng); ghi đo prepare/series", async () => {
  let prepares = 0;
  const bad = onceSeries(async () => { prepares++; throw new Error("kho lỗi"); }, "X");
  await assert.rejects(bad(), /kho lỗi/); await assert.rejects(bad(), /kho lỗi/);
  assert.equal(prepares, 1);
  const tm = createTimer();
  await onceSeries(async () => async () => ({}), "Y", tm)();
  assert.match(tm.header(), /^prepare;dur=\d+, series;dur=\d+, total;dur=\d+$/);
});

test("route: Insight và đồng thuận dùng CHUNG một getSeries; tuyến /strategies/patterns giữ nguyên", () => {
  const src = fs.readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const a = src.indexOf('router.get("/pring/insight/:symbol"'), b = src.indexOf('router.get("/pring/registry"');
  const body = src.slice(a, b);
  assert.match(body, /const getSeries = seriesOnce\(rt, symbol, tm\);/);
  assert.match(body, /patternNotesFor\(rt, symbol, getSeries\)/);
  assert.equal((body.match(/createScreenerSeries\(/g) ?? []).length, 0, "route Insight không tự nạp lần nữa");
  const notes = src.slice(src.indexOf("async function patternNotesFor("), src.indexOf('router.get("/pattern-notes/:symbol"'));
  assert.equal((notes.match(/createScreenerSeries\(/g) ?? []).length, 0);
  assert.match(notes, /runCpu\("patternDetail", \[symbol, await getSeries\(\)\]\)/);
});
