import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createWorldHousingRouter } from "../src/routes/worldHousing.js";

async function get(app, path) {
  const server = app.listen(0);
  try { const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`); return { status: r.status, headers: r.headers, json: await r.json() }; }
  finally { server.close(); }
}

test("housing: bản chụp thật có 9 quốc gia, đủ trường mà giao diện đọc, cùng hợp đồng { countries }", async () => {
  const app = express(); app.use("/api/global/housing", createWorldHousingRouter());
  const r = await get(app, "/api/global/housing");
  assert.equal(r.status, 200);
  assert.equal(r.json.countries.length, 9);
  for (const c of r.json.countries) {
    for (const k of ["country_code", "country_name", "quarter_label", "real_index_value", "yoy_change_percent", "source", "fetched_at"]) assert.ok(k in c, `${c.country_code} thiếu ${k}`);
    assert.equal(typeof c.real_index_value, "number");
  }
  assert.equal(new Set(r.json.countries.map((c) => c.country_code)).size, 9);
  assert.equal(r.headers.get("x-data-source"), "snapshot");
  assert.match(r.headers.get("x-data-fetched-at"), /^2026-11-21/);
});

test("housing: dữ liệu truyền vào được dùng; rỗng thì trả mảng rỗng, không lỗi", async () => {
  const app = express(); app.use("/h", createWorldHousingRouter({ data: { countries: [] } }));
  const r = await get(app, "/h");
  assert.deepEqual(r.json, { countries: [] });
});
