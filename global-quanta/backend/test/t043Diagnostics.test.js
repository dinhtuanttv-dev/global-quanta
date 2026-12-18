// T-043: parser SignalR với invocation sai kiểu; /health không lộ định danh.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSignalrFrames } from "../src/market/stream/signalrConnection.js";
import { safePath, safeSegId } from "../src/market/loopLag.js";

test("invocation sai kiểu (H là object không ép được chuỗi) bị bỏ, broadcast hợp lệ phía sau vẫn đọc được", () => {
  const good = { H: "FcMarketDataV2Hub", M: "Broadcast", A: [JSON.stringify({ DataType: "X", Content: JSON.stringify({ Symbol: "FPT" }) })] };
  const raw = JSON.stringify({ M: [{ H: { toString: null }, M: "Broadcast", A: [] }, good] });
  const out = parseSignalrFrames(raw);
  assert.equal(out.length, 1);
  assert.equal(out[0].Content.Symbol, "FPT");
});

test("/health: đoạn kho của người dùng chỉ ghi loại; đường dẫn có số / id bị che", () => {
  assert.equal(safeSegId("kv/user-filters:3f2a9c"), "kv/*");
  assert.equal(safeSegId("tbl/market_adjusted_series/k-FPT"), "tbl/market_adjusted_series/k-FPT");
  assert.equal(safePath("/api/elite/users/7c9e-41"), "/api/elite/users/:x");
  assert.equal(safePath("/api/market/strategies/patterns"), "/api/market/strategies/patterns");
});
