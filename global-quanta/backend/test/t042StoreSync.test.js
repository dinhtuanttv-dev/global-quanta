// T-042 L1c: kho đoạn đĩa ghi thời gian thao tác đồng bộ (đọc/ghi/ước lượng kích thước) vào /health.eventLoop.sync.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSegments } from "../src/market/store/diskSegments.js";
import { startLoopLag, loopLagSnapshot, resetLoopLagForTest } from "../src/market/loopLag.js";

test("đọc đĩa + ghi đĩa + ước lượng kích thước được đếm theo loại đoạn", () => {
  startLoopLag(); resetLoopLagForTest();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t042seg-"));
  try {
    const a = createSegments({ dir });
    a.put("md/2026-12-18", { x: Array.from({ length: 1000 }, (_, i) => i) }, { sync: true });
    const b = createSegments({ dir }); // RAM trống -> đọc đĩa
    assert.equal(b.get("md/2026-12-18").x.length, 1000);
    const t = loopLagSnapshot().sync.totals;
    assert.equal(t["write:md"].n, 1);
    assert.equal(t["read:md"].n, 1);
    assert.equal(t["size:md"].n, 2);
    assert.ok(Array.isArray(loopLagSnapshot().sync.slow));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
