import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTaHours } from "../src/market/adjusted/taHours.js";

test("nguồn trả rỗng hai cửa sổ liền: hôm sau vẫn thử tải thêm, không chốt 'xong' vĩnh viễn", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "th257-"));
  let clock = Date.parse("2026-12-26T03:00:00Z"), calls = 0;
  const bar = (d) => ({ date: `${d}T09:15:00`, open: 1, high: 1, low: 1, close: 1, volume: 1 });
  const provider = { isConfigured: () => true, getIntradayOhlcv: async () => [], getIntradayRange: async (_s, from) => { calls++; return calls === 1 ? [bar(from < "2026-12-25" ? "2026-12-25" : from)] : []; } };
  const make = () => createTaHours({ service: { router: { providers: { ssiFcV2: provider } }, cache: { wrap: (_k, _t, f) => f() } }, taSeries: { get: async () => ({ bars: [], priceBasis: "NONE" }) }, dir, years: 2, now: () => clock, pauseMs: 0, sleep: async () => {}, log: { warn() {} } });
  const a = make();
  await a.get({ symbol: "FPT" });
  await a.idle();
  assert.equal((await a.get({ symbol: "FPT" })).backfill.done, true);
  const before = calls;
  clock += 25 * 3_600_000;
  const b = make();
  assert.equal((await b.get({ symbol: "FPT" })).backfill.done, false);
  await b.idle();
  assert.ok(calls > before + 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
