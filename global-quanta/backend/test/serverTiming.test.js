// T-066 PR0: Server-Timing của route Pring Insight — chỉ thêm tiêu đề, không đổi thân phản hồi.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createTimer } from "../src/market/serverTiming.js";

test("createTimer: ghi từng bước kể cả khi ném lỗi, cộng dồn cùng tên, có total, tên được làm sạch", async () => {
  let t = 0; const now = () => t;
  const tm = createTimer(now);
  assert.equal(tm.header(), null, "chưa đo gì thì không có tiêu đề");
  assert.equal(await tm.time("series", async () => { t += 120; return 7; }), 7);
  await assert.rejects(tm.time("cpu", async () => { t += 30; throw new Error("x"); }), /x/);
  await tm.time("series", async () => { t += 5; });
  t += 10;
  assert.equal(tm.header(), "series;dur=125, cpu;dur=30, total;dur=165");
  const tm2 = createTimer(now); await tm2.time("a b;c", async () => { t += 1; });
  assert.match(tm2.header(), /^a_b_c;dur=1, total;dur=1$/);
});

test("route Pring Insight: đặt Server-Timing, đo prepare/series/cpu/notes, không đổi thân phản hồi", () => {
  const src = fs.readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const start = src.indexOf('router.get("/pring/insight/:symbol"');
  const end = src.indexOf('router.get("/pring/registry"');
  assert.ok(start > 0 && end > start);
  const body = src.slice(start, end);
  for (const name of ["cpu", "notes"]) assert.match(body, new RegExp(`tm\\.time\\("${name}"`), `thiếu đo ${name}`);
  assert.match(body, /seriesOnce\(rt, symbol, tm\)/, "prepare/series được đo qua onceSeries(…, tm)"); // T-066 PR0b
  assert.match(body, /res\.set\("Server-Timing", st\)/);
  assert.match(body, /res\.json\(\{ \.\.\.insight, consensus, breadth: breadthOut, \.\.\.\(map \? \{ map \} : \{\}\) \}\)/, "thân phản hồi giữ nguyên khi tắt cờ bản đồ");
});
