// T-198: giọng đọc Thần đèn (Google Cloud TTS Chirp 3: HD) — mô-đun + route /api/genie/tts.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createGenieTts, TTS_ENDPOINT, TTS_LIMITS, vnMonth } from "../src/market/genie/tts.js";
import { createGenieRouter, createRateLimiter } from "../src/routes/genie.js";

const MP3 = Buffer.from("ID3-fake-mp3");
function fakeFetch({ status = 200, body = { audioContent: MP3.toString("base64") } } = {}) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: status >= 200 && status < 300, status, json: async () => body }; };
  f.calls = calls;
  return f;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "genie-tts-"));
const flush = () => new Promise((r) => setTimeout(r, 30));

test("tts: không có khoá → enabled=false, synth báo no-key và không gọi mạng", async () => {
  const f = fakeFetch();
  const t = createGenieTts({ env: {}, fetchImpl: f });
  assert.equal(t.enabled(), false);
  await assert.rejects(t.synth("Chào bạn"), (e) => e.code === "no-key");
  assert.equal(f.calls.length, 0);
});

test("tts: gọi đúng endpoint, khoá trong header (không trong URL), giọng vi-VN Chirp 3: HD, MP3; đọc lại lấy đệm", async () => {
  const f = fakeFetch();
  const t = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k-test", GENIE_TTS_VOICE: "Charon" }, fetchImpl: f });
  const a = await t.synth("  Chào   bạn, đèn đã sáng.  ");
  assert.deepEqual(a.audio, MP3); assert.equal(a.cached, false);
  assert.equal(f.calls.length, 1);
  const c = f.calls[0];
  assert.equal(c.url, TTS_ENDPOINT); assert.ok(!c.url.includes("k-test"));
  assert.equal(c.init.headers["x-goog-api-key"], "k-test");
  assert.deepEqual(c.body, { input: { text: "Chào bạn, đèn đã sáng." }, voice: { languageCode: "vi-VN", name: "vi-VN-Chirp3-HD-Charon" }, audioConfig: { audioEncoding: "MP3" } });
  const b = await t.synth("Chào bạn, đèn đã sáng.");
  assert.equal(b.cached, true); assert.equal(f.calls.length, 1);
  const s = await t.status();
  assert.equal(s.usedChars, "Chào bạn, đèn đã sáng.".length); assert.equal(s.voice, "vi-VN-Chirp3-HD-Charon");
});

test("tts: giọng lạ → Kore; câu dài cắt ở 400 ký tự; chuỗi rỗng → bad", async () => {
  const f = fakeFetch();
  const t = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k", GENIE_TTS_VOICE: "Hacker" }, fetchImpl: f });
  await t.synth("a".repeat(1000));
  assert.equal(f.calls[0].body.voice.name, "vi-VN-Chirp3-HD-Kore");
  assert.equal(f.calls[0].body.input.text.length, TTS_LIMITS.maxLen);
  await assert.rejects(t.synth("   "), (e) => e.code === "bad");
});

test("tts: trần ký tự tháng chặn trước khi gọi mạng; sang tháng mới đếm lại", async () => {
  const f = fakeFetch();
  let now = Date.parse("2026-12-31T10:00:00Z");
  const t = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k", GENIE_TTS_MONTH_CHARS: "10" }, fetchImpl: f, now: () => now });
  await t.synth("12345678");
  await assert.rejects(t.synth("abcdef"), (e) => e.code === "budget");
  assert.equal(f.calls.length, 1);
  now = Date.parse("2026-12-31T18:00:00Z"); // 01:00 ngày 01/01 giờ VN
  assert.equal(vnMonth(now), "2027-01");
  await t.synth("abcdef");
  assert.equal(f.calls.length, 2);
});

test("tts: lỗi dịch vụ — 429 → quota, 500 → upstream, thiếu audioContent → upstream, mạng hỏng → upstream; lỗi không bị đệm", async () => {
  for (const [status, code] of [[429, "quota"], [500, "upstream"]]) {
    const t = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, fetchImpl: fakeFetch({ status, body: { error: {} } }) });
    await assert.rejects(t.synth("x"), (e) => e.code === code);
    assert.equal((await t.status()).usedChars, 0);
  }
  const empty = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, fetchImpl: fakeFetch({ body: {} }) });
  await assert.rejects(empty.synth("x"), (e) => e.code === "upstream");
  const down = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, fetchImpl: async () => { throw new Error("ECONNRESET"); } });
  await assert.rejects(down.synth("x"), (e) => e.code === "upstream");
});

test("tts: hai lượt cùng câu cùng lúc chỉ gọi mạng một lần", async () => {
  const f = fakeFetch();
  const t = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, fetchImpl: f });
  const [a, b] = await Promise.all([t.synth("Cùng câu"), t.synth("Cùng câu")]);
  assert.deepEqual(a.audio, b.audio); assert.equal(f.calls.length, 1);
});

test("tts: volume — âm thanh và sổ ký tự còn sau khi Gateway khởi động lại", async () => {
  const dir = tmp();
  try {
    const f1 = fakeFetch();
    const t1 = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, dir, fetchImpl: f1 });
    await t1.synth("Lưu xuống đĩa"); await flush();
    const f2 = fakeFetch();
    const t2 = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, dir, fetchImpl: f2 });
    const r = await t2.synth("Lưu xuống đĩa");
    assert.equal(r.cached, true); assert.equal(f2.calls.length, 0); assert.deepEqual(r.audio, MP3);
    assert.equal((await t2.status()).usedChars, "Lưu xuống đĩa".length);
    assert.equal((await t2.status()).persistent, true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

async function withApp(opts, fn) {
  const app = express(); app.use(express.json());
  app.use("/api/genie", createGenieRouter({ getService: () => ({}), ...opts }));
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/genie`;
  const post = (text) => fetch(`${base}/tts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  try { await fn(post); } finally { server.close(); }
}

test("route /tts: công tắc tắt (hoặc không truyền cổng) → 404 như main", async () => {
  const tts = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k" }, fetchImpl: fakeFetch() });
  await withApp({ tts }, async (post) => { assert.equal((await post("Chào")).status, 404); });
  await withApp({ tts, ttsGate: () => ({ status: 404, body: { error: "tắt", disabled: true } }) }, async (post) => {
    const r = await post("Chào"); assert.equal(r.status, 404); assert.equal((await r.json()).disabled, true);
  });
});

test("route /tts: bật — MP3 khi đạt; thiếu khoá 503 no-key; chữ rỗng 400; hết trần 503 budget; quá lượt 429", async () => {
  const on = () => null;
  await withApp({ ttsGate: on, tts: createGenieTts({ env: {}, fetchImpl: fakeFetch() }) }, async (post) => {
    const r = await post("Chào"); assert.equal(r.status, 503); assert.equal((await r.json()).code, "no-key");
  });
  const tts = createGenieTts({ env: { GOOGLE_TTS_API_KEY: "k", GENIE_TTS_MONTH_CHARS: "8" }, fetchImpl: fakeFetch() });
  await withApp({ ttsGate: on, tts, ttsLimiter: createRateLimiter({ perHour: 2 }) }, async (post) => {
    const ok = await post("Chào");
    assert.equal(ok.status, 200); assert.equal(ok.headers.get("content-type"), "audio/mpeg");
    assert.deepEqual(Buffer.from(await ok.arrayBuffer()), MP3);
    assert.equal((await post("  ")).status, 400);
    const over = await post("Quá trần ký tự"); assert.equal(over.status, 503); assert.equal((await over.json()).code, "budget");
    const lim = await post("Chào"); assert.equal(lim.status, 429); assert.equal((await lim.json()).code, "rate");
  });
});
