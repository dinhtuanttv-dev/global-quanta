// GEMINI_QUOTA_STOP (23/12/2026): 429 hết hạn mức dừng cả chuỗi Gemini và cho mọi lời gọi nghỉ; tắt = y như main.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { callGeminiJSON, GeminiAllModelsFailedError } from "../src/services/geminiClient.js";
import { withGeminiFallback, resetGeminiCooldown } from "../src/market/catalystChat/chatService.js";
import { geminiQuotaWaitMs, quotaDelayMs, resetGeminiQuota, isGeminiQuotaError, GEMINI_QUOTA_DEFAULT_MS, GEMINI_QUOTA_MAX_MS } from "../src/services/geminiQuota.js";

const QUOTA_BODY = JSON.stringify({ error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details.", status: "RESOURCE_EXHAUSTED",
  details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "37s" }] } });

async function withEnv(vars, fn) {
  const saved = { fetch: globalThis.fetch, ...Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]])) };
  for (const [k, v] of Object.entries(vars)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  try { return await fn(); }
  finally {
    globalThis.fetch = saved.fetch;
    for (const k of Object.keys(vars)) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
}

beforeEach(() => { resetGeminiQuota(); resetGeminiCooldown(); });

test("bật: 429 ở mô hình đầu → dừng cả chuỗi, đúng 1 yêu cầu, lỗi 429 mang retryAfter", async () => {
  await withEnv({ GEMINI_API_KEY: "k", GEMINI_QUOTA_STOP: "1" }, async () => {
    const calls = [];
    globalThis.fetch = async (u) => { calls.push(u); return { ok: false, status: 429, text: async () => QUOTA_BODY }; };
    await assert.rejects(callGeminiJSON({ systemPrompt: "s", parts: [], models: ["a", "b", "c", "d"], retryMs: 0 }),
      (e) => e instanceof GeminiAllModelsFailedError && e.status === 429 && e.quota === true && e.retryAfter >= 36 && isGeminiQuotaError(e));
    assert.equal(calls.length, 1);
    assert.ok(geminiQuotaWaitMs() > 30_000 && geminiQuotaWaitMs() <= 37_000);
    // trong thời gian nghỉ: không gọi mạng nữa
    await assert.rejects(callGeminiJSON({ systemPrompt: "s", parts: [], models: ["a", "b"], retryMs: 0 }), (e) => e.status === 429);
    assert.equal(calls.length, 1);
  });
});

test("tắt (mặc định): 429 vẫn thử mọi mô hình và thử lại mỗi mô hình một lần như main", async () => {
  await withEnv({ GEMINI_API_KEY: "k", GEMINI_QUOTA_STOP: undefined }, async () => {
    let n = 0;
    globalThis.fetch = async () => { n++; return { ok: false, status: 429, text: async () => QUOTA_BODY }; };
    await assert.rejects(callGeminiJSON({ systemPrompt: "s", parts: [], models: ["a", "b", "c", "d"], retryMs: 0 }), (e) => e.attempts.length === 8);
    assert.equal(n, 8);
    assert.equal(geminiQuotaWaitMs(), 0);
  });
});

test("bật: 503 quá tải vẫn chuyển mô hình kế tiếp", async () => {
  await withEnv({ GEMINI_API_KEY: "k", GEMINI_QUOTA_STOP: "1" }, async () => {
    const seen = [];
    globalThis.fetch = async (u) => { const m = u.split("/models/")[1].split(":")[0]; seen.push(m);
      return m === "a" ? { ok: false, status: 503, text: async () => "" } : { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"x":1}' }] } }] }) }; };
    const r = await callGeminiJSON({ systemPrompt: "s", parts: [], models: ["a", "b"], retryMs: 0 });
    assert.equal(r.modelUsed, "b");
    assert.deepEqual(seen, ["a", "b"]);
    assert.equal(geminiQuotaWaitMs(), 0);
  });
});

const quotaErr = () => Object.assign(new Error(`[GoogleGenerativeAI Error]: [429 Too Many Requests] You exceeded your current quota ${QUOTA_BODY}`), { status: 429 });

test("chat bật: 429 không chuyển mô hình, lượt sau báo 429 ngay không gọi", async () => {
  const opened = []; let sends = 0;
  const open = (name) => { opened.push(name); return { sendMessageStream: async () => { sends++; throw quotaErr(); }, getHistory: async () => [] }; };
  const m = withGeminiFallback(["m1", "m2", "m3"], open, Date.now, { quotaStop: true });
  await assert.rejects(m.startChat({ history: [] }).sendMessageStream("hi"), (e) => isGeminiQuotaError(e));
  assert.deepEqual(opened, ["m1"]);
  assert.equal(sends, 1);
  const again = withGeminiFallback(["m1", "m2", "m3"], open, Date.now, { quotaStop: true });
  await assert.rejects(again.startChat({ history: [] }).sendMessageStream("hi"), (e) => e.status === 429 && e.quota === true);
  assert.equal(sends, 1);
});

test("chat tắt: 429 chuyển hết chuỗi như main", async () => {
  const opened = [];
  const open = (name) => { opened.push(name); return { sendMessageStream: async () => { throw quotaErr(); }, getHistory: async () => [] }; };
  const m = withGeminiFallback(["m1", "m2", "m3"], open, Date.now);
  await assert.rejects(m.startChat({ history: [] }).sendMessageStream("hi"));
  assert.deepEqual(opened, ["m1", "m2", "m3"]);
  assert.equal(geminiQuotaWaitMs(), 0);
});

test("quotaDelayMs: đọc retryDelay, mặc định 60 s, trần 1 giờ", () => {
  assert.equal(quotaDelayMs(QUOTA_BODY), 37_000);
  assert.equal(quotaDelayMs("Please retry in 12.4s."), 12_400);
  assert.equal(quotaDelayMs("không có"), GEMINI_QUOTA_DEFAULT_MS);
  assert.equal(quotaDelayMs('"retryDelay": "99999s"'), GEMINI_QUOTA_MAX_MS);
});
