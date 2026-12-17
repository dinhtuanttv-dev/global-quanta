// B4 (docs/vi-mo-tac-dong/02 §4): biến động giá thô kể từ tin — một mã, không lợi suất vượt theo chiều, sau FEATURE_IMPACT_V2.
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createPriceReaction, directCardsOf, reactionRow } from "../src/market/impact/priceReaction.js";
import { createCatalystRouter } from "../src/routes/catalysts.js";
import { featureGate } from "../src/market/featureFlags.js";

const bars = [{ date: "2026-12-10", close: 100 }, { date: "2026-12-11", close: 102 }, { date: "2026-12-14", close: 105 }, { date: "2026-12-15", close: 110, partial: true }];
const idx = [{ date: "2026-12-10", close: 1600 }, { date: "2026-12-11", close: 1610 }, { date: "2026-12-14", close: 1620 }, { date: "2026-12-15", close: 1632 }];
const snap = { scannedAt: "2026-12-15T03:00:00Z", sectors: [
  { sector: "Thep", primaryCards: [{ ticker: "HPG", sourceId: "e1", sourceTitle: "Tin 1", direction: "benefit", horizon: "short" }, { ticker: "HSG", sourceId: "e9", sourceTitle: "x", direction: "harm" }], cascadeCards: [] },
  { sector: "Xay dung", primaryCards: [{ ticker: "HPG", sourceId: "e1", sourceTitle: "Tin 1", direction: "benefit" }, { ticker: "HPG", sourceId: "e2", sourceTitle: "Tin 2", direction: "harm" }], cascadeCards: [] },
] };

test("directCardsOf: chỉ thẻ trực tiếp của mã, khử trùng sourceId giữa các ngành", () => {
  assert.deepEqual(directCardsOf(snap, "HPG").map((c) => c.sourceId), ["e1", "e2"]);
  assert.deepEqual(directCardsOf(null, "HPG"), []);
});

test("reactionRow: mốc = đóng cửa phiên công bố theo giờ VN, lợi suất thô mã và VN-Index để riêng", () => {
  // 2026-12-10T20:00Z = 03:00 sáng 11/12 giờ VN -> mốc là phiên 11/12
  const r = reactionRow({ sourceId: "e1", title: "Tin 1", direction: "benefit" }, "2026-12-10T20:00:00Z", bars, idx);
  assert.equal(r.baseDate, "2026-12-11");
  assert.equal(r.sessions, 2);
  assert.equal(r.stockPct, Math.round((110 / 102 - 1) * 1e4) / 1e4);
  assert.equal(r.indexPct, Math.round((1632 / 1610 - 1) * 1e4) / 1e4);
  assert.equal(r.partial, true);
  assert.equal("sar" in r || "excess" in r || "alignedPct" in r, false);
  assert.match(reactionRow({ sourceId: "x" }, null, bars, idx).reasonVi, /ngày đăng/);
  assert.match(reactionRow({ sourceId: "x" }, "2026-01-01T00:00:00Z", bars, idx).reasonVi, /giá/);
});

test("dịch vụ: tra ngày từng tin, một lần đọc giá cho mỗi chuỗi, cache theo mã, mã sai -> 400", async () => {
  let barCalls = 0, t = 1_000;
  const svc = createPriceReaction({ readSnapshot: async () => snap, getBars: async (s) => { barCalls++; return s === "VNINDEX" ? idx : bars; },
    getRadarEvent: async (id) => (id === "e1" ? { publishedAt: "2026-12-10T20:00:00Z" } : null), now: () => t, ttlMs: 60_000 });
  const a = await svc.ticker("hpg");
  assert.equal(a.ticker, "HPG");
  assert.equal(a.items.length, 2);
  assert.equal(a.items[0].baseDate, "2026-12-11");
  assert.match(a.items[1].reasonVi, /ngày đăng/);
  assert.equal(barCalls, 2);
  await svc.ticker("HPG"); assert.equal(barCalls, 2);
  t += 61_000; await svc.ticker("HPG"); assert.equal(barCalls, 4);
  await assert.rejects(svc.ticker("HP G!"), (e) => e.statusCode === 400);
  const none = await svc.ticker("VCB");
  assert.deepEqual(none.items, []);
});

async function call(features) {
  const app = express();
  app.use("/api/catalysts", createCatalystRouter({ getStore: () => ({ list: async () => [] }), getReaction: () => ({ ticker: async (t) => ({ ticker: t, items: [] }) }), reactionGate: () => featureGate(features, "impactV2") }));
  const srv = app.listen(0); const port = srv.address().port;
  try { const r = await fetch(`http://127.0.0.1:${port}/api/catalysts/reaction/HPG`); return { status: r.status, body: await r.json() }; } finally { srv.close(); }
}
test("route: tắt công tắc -> 404 disabled; bật -> 200", async () => {
  const off = await call({ impactV2: false });
  assert.equal(off.status, 404); assert.equal(off.body.disabled, true);
  const dflt = await call(undefined);
  assert.equal(dflt.status, 404);
  const on = await call({ impactV2: true });
  assert.equal(on.status, 200); assert.equal(on.body.ticker, "HPG");
});
