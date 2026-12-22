// Hội đồng phương pháp M3: route /api/brain/council (tắt = 404 như main, đăng nhập, chỉ chủ dự án). Cần express trong node_modules.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { buildCouncil } from "../src/market/brain/council/council.js";
import { createBrainCouncilRouter } from "../src/routes/brainCouncil.js";

test("Route /api/brain/council: tắt → 404; chưa đăng nhập → 401; không phải chủ → 403; chủ → bảng", async () => {
  let flags = { brainCouncil: false };
  const svc = { lookup: async (t) => buildCouncil({ ticker: t, readings: [] }), runFor: async () => ({ tickers: 0, events: [] }), status: () => ({ enabled: true }) };
  const app = express();
  app.use("/api/brain/council", createBrainCouncilRouter({ getCouncil: () => svc, verifyUser: async (h) => (h === "Bearer owner" ? "u1" : h === "Bearer other" ? "u2" : null), getFeatures: () => flags, owners: () => ["u1"] }));
  app.use((req, res) => res.status(404).json({ error: "main" }));
  const server = app.listen(0); await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}/api/brain/council`;
  try {
    assert.equal((await fetch(`${base}?ticker=HPG`, { headers: { authorization: "Bearer owner" } })).status, 404);
    flags = { brainCouncil: true };
    assert.equal((await fetch(`${base}?ticker=HPG`)).status, 401);
    assert.equal((await fetch(`${base}?ticker=HPG`, { headers: { authorization: "Bearer other" } })).status, 403);
    assert.equal((await fetch(`${base}?ticker=H`, { headers: { authorization: "Bearer owner" } })).status, 400);
    const r = await fetch(`${base}?ticker=HPG`, { headers: { authorization: "Bearer owner" } });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.council.ticker, "HPG"); assert.match(j.text, /Chưa có phương pháp nào có dữ liệu/);
    assert.equal((await fetch(`${base}/run`, { method: "POST", headers: { authorization: "Bearer owner" } })).status, 200);
  } finally { server.close(); }
});
