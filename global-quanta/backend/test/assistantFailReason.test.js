// Lý do lỗi bậc D: hết tín dụng / khoá sai của Anthropic phải hiện rõ trong /api/genie/health (trước đây gộp chung "error").
import test from "node:test";
import assert from "node:assert/strict";
import { failReasonD } from "../src/market/brain/assistant.js";

test("Anthropic hết tín dụng (400 credit balance) → billing", () => {
  const e = Object.assign(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}}'), { status: 400 });
  assert.equal(failReasonD(e), "billing");
});

test("402 / billing → billing", () => {
  assert.equal(failReasonD(Object.assign(new Error("payment required"), { status: 402 })), "billing");
});

test("401 / 403 → auth", () => {
  assert.equal(failReasonD(Object.assign(new Error("invalid x-api-key"), { status: 401 })), "auth");
  assert.equal(failReasonD(Object.assign(new Error("permission denied"), { status: 403 })), "auth");
});

test("các lý do cũ giữ nguyên", () => {
  assert.equal(failReasonD(Object.assign(new Error("x"), { reason: "no-key" })), "no-key");
  assert.equal(failReasonD(Object.assign(new Error("rate limited"), { status: 429 })), "quota");
  assert.equal(failReasonD(Object.assign(new Error("Overloaded"), { status: 529 })), "overloaded");
  assert.equal(failReasonD(new Error("request timed out")), "timeout");
  assert.equal(failReasonD(Object.assign(new Error("bad request"), { status: 400 })), "error");
});
