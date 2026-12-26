process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import { getUserChartState, saveUserChartState } from "../src/market/watchlists/userChartState.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

const line = (id) => ({ id, toolType: "trendline", p1: { date: "2026-09-01", price: 60000 }, p2: { date: "2026-09-20", price: 62000 }, createdAt: 1 });
const ids = async (store) => (await getUserChartState(store, "u1", "FPT")).primitives.map((p) => p.id);

test("T-256: nét cọ bị giao diện T-247 gọn (mất f, gộp theo ngày) được trả lại đủ điểm", async () => {
  const fine = [10.111, 10.5, 9.9, 10.2, 10.3, 10.4].map((price, i) => ({ date: "2026-10-01", price, f: (i + 1) / 10 }))
    .concat({ date: "2026-10-02", price: 11.234, f: 0.5 });
  // Đúng cái bản T-247 gửi lại: đầu, cao nhất, thấp nhất, cuối của mỗi ngày; giá làm tròn 2 số; không có f.
  const sent = [["2026-10-01", 10.11], ["2026-10-01", 10.5], ["2026-10-01", 9.9], ["2026-10-01", 10.4], ["2026-10-02", 11.23]].map(([date, price]) => ({ date, price }));
  const brush = { id: "br", toolType: "shape", kind: "brush", points: fine, createdAt: 1 };
  const store = createMemoryStore();
  await saveUserChartState(store, "u1", "FPT", { primitives: [brush], kinds: ["brush"] });
  await saveUserChartState(store, "u1", "FPT", { primitives: [{ ...brush, points: sent }] });
  assert.deepEqual((await getUserChartState(store, "u1", "FPT")).primitives[0].points, fine);
});

test("T-256: giao diện cũ không khai kinds chỉ nạp 100 hình -> hình từ 101 không bị xoá; xoá trong 100 đầu vẫn xoá", async () => {
  const all = Array.from({ length: 130 }, (_, i) => line(`l${i}`)), store = createMemoryStore();
  await saveUserChartState(store, "u1", "FPT", { primitives: all, kinds: [] });
  await saveUserChartState(store, "u1", "FPT", { primitives: all.slice(1, 100) });
  assert.deepEqual((await ids(store)).sort(), all.slice(1).map((p) => p.id).sort());
});
