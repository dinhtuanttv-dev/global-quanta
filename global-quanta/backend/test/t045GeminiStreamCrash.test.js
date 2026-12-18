// T-045 (18/12/2026): Gateway khởi động lại vòng tròn — stream Gemini "Failed to parse stream" làm `response` bị từ chối không ai bắt,
// Node 20 thoát tiến trình. Đọc stream lỗi phải chỉ ném lỗi cho người đọc, không sinh unhandledRejection.
import test from "node:test";
import assert from "node:assert/strict";
import { geminiSession } from "../src/market/catalystChat/chatService.js";

function brokenModel() {
  const err = new Error("[GoogleGenerativeAI Error]: Failed to parse stream");
  return {
    async generateContentStream() {
      const response = new Promise((_, rej) => setTimeout(() => rej(err), 5));
      async function* stream() { yield { candidates: [{ content: { parts: [{ text: "a" }] } }], text: () => "a" }; await new Promise((r) => setTimeout(r, 10)); throw err; }
      return { stream: stream(), response };
    },
  };
}

test("geminiSession: stream hỏng -> người đọc nhận lỗi, không có unhandledRejection", async () => {
  const seen = [];
  const listeners = process.listeners("unhandledRejection");
  process.removeAllListeners("unhandledRejection");
  const on = (e) => seen.push(e);
  process.on("unhandledRejection", on);
  try {
    const s = geminiSession(brokenModel());
    const res = await s.sendMessageStream("xin chào");
    // Giống geminiEngine: đọc stream trước, lỗi -> thoát, không bao giờ await res.response.
    await assert.rejects(async () => { for await (const _ of res.stream) { /* đọc */ } }, /Failed to parse stream/);
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(seen.map((e) => String(e?.message ?? e)), []);
    await assert.rejects(res.response, /Failed to parse stream/); // ai chờ vẫn nhận lỗi
  } finally {
    process.removeListener("unhandledRejection", on);
    for (const l of listeners) process.on("unhandledRejection", l);
  }
});
