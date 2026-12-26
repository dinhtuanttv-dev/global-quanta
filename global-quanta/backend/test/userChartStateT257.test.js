import test from "node:test";
import assert from "node:assert/strict";
import { saveUserChartState } from "../src/market/watchlists/userChartState.js";

const line = (id) => ({ id, toolType: "shape", kind: "hline", points: [{ date: "2026-10-01", price: 100 }], createdAt: 1 });
function slowStore() {
  let row = null;
  const wait = () => new Promise((r) => setTimeout(r, 5));
  return { row: () => row, selectRows: async () => { await wait(); return row ? [structuredClone(row)] : []; }, upsertRows: async (_t, rows) => { await wait(); row = structuredClone(rows[0]); } };
}

test("hai lần lưu cùng lúc với cùng phiên bản: một được, một nhận 409, không mất hình âm thầm", async () => {
  const store = slowStore();
  const [a, b] = await Promise.allSettled([
    saveUserChartState(store, "u", "FPT", { primitives: [line("a")], baseUpdatedAt: null, kinds: ["hline"] }),
    saveUserChartState(store, "u", "FPT", { primitives: [line("b")], baseUpdatedAt: null, kinds: ["hline"] }),
  ]);
  assert.equal(a.status, "fulfilled");
  assert.equal(b.status, "rejected");
  assert.equal(b.reason.statusCode ?? b.reason.status, 409);
  assert.deepEqual(store.row().primitives.map((p) => p.id), ["a"]);
});
