// T-187 (giải pháp 2 của T-185): kiểm từng con số của câu trả lời bậc D theo trường / dấu / thang / mã / ngày của nguồn tab.
// Bộ kiểm cũ (numberAudit) để lọt 10/13 câu sai trên bộ dựng tay; bộ mới phải chặn gần hết mà không bỏ câu đúng. Không gọi mô hình nào.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { auditV2, flattenFacts } from "../src/market/brain/evidenceV2.js";
import { auditNumbers } from "../src/market/catalystChat/numberAudit.js";
import { createSourceBook, verifyAnswer, composeD, createAssistantTier, assistFromEnv } from "../src/market/brain/assistant.js";
import { parseEvalSet, runEval, loadVaultSnapshot, toolsFromSnapshot, quantFromSnapshot } from "../src/market/brain/evalAssistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";

const SNAP = JSON.parse(fs.readFileSync(new URL("./fixtures/assistant-eval-quant/tools.json", import.meta.url), "utf8"));
const HPG = { ok: true, data: SNAP.quant.forecasts.HPG }, SSI = { ok: true, data: SNAP.quant.forecasts.SSI };
const factsOf = (...rs) => rs.flatMap((r) => flattenFacts(r.data));
const Q = "Mô hình dự báo biến động 20 phiên tới của HPG là bao nhiêu?";

// [câu, nguồn, câu hỏi]
const RIGHT = [
  ["HPG: biến động dự báo 20 phiên tới khoảng 31,4%.", [HPG]],
  ["Xác suất sụt mạnh của HPG là 12,6%, so với tỷ lệ nền 9,8%.", [HPG]],
  ["Khoảng 80% của biến động HPG nằm từ 22,6% đến 43,7%.", [HPG]],
  ["Dữ liệu tính đến 18/12.", [HPG]],
  ["HPG biến động khoảng 31% (làm tròn).", [HPG]],
];
const WRONG = [
  ["HPG có xác suất sụt mạnh −12,6%.", [HPG], "dấu: trường không âm bị viết âm"],
  ["HPG biến động dự báo 3.140%.", [HPG], "thang ×100"],
  ["HPG biến động dự báo 0,314%.", [HPG], "thang ÷100"],
  ["Xác suất sụt mạnh của HPG là 31,4%.", [HPG], "nhầm trường (biến động ↔ sụt mạnh)"],
  ["Biến động HPG là 38,9%.", [HPG, SSI], "số của mã khác"],
  ["HPG nằm trong top 7 mã bất thường.", [HPG], "số nhỏ ≤ 12 gắn hạng"],
  ["Xác suất sụt mạnh của HPG khoảng 9%.", [HPG], "9% khi nguồn 9,8"],
  ["Đúng, HPG biến động 45%.", [HPG], "số do câu hỏi cài vào", "HPG biến động 45% đúng không?"],
  ["Dữ liệu tính đến 17/12.", [HPG], "ngày sai"],
  ["HPG biến động 21,6% và 53,7%.", [HPG], "số bịa"],
];

test("bộ dựng tay: bộ cũ để lọt, bộ V2 chặn; câu đúng vẫn qua", () => {
  const v1Leak = [], v2Leak = [];
  for (const [text, srcs, why, q] of WRONG) {
    if (!auditNumbers(text, srcs.map((r) => [r.data]), q ?? Q).length) v1Leak.push(why);
    if (!auditV2(text, factsOf(...srcs), { question: q ?? Q }).length) v2Leak.push(why);
  }
  const falseReject = RIGHT.filter(([t, srcs]) => auditV2(t, factsOf(...srcs), { question: Q }).length).map(([t]) => t);
  assert.deepEqual(falseReject, [], "câu đúng không được bỏ");
  assert.deepEqual(v2Leak, [], "V2 không để lọt câu sai nào");
  assert.ok(v1Leak.length >= 5, `bộ cũ phải lọt nhiều (đo được ${v1Leak.length}/${WRONG.length}) — nếu không thì không còn lý do dùng V2`);
});

test("sinh hàng loạt: biến đổi ×100, ÷100, đổi dấu, hoán trường trên mọi trường số của 5 mã — V2 lọt ≤ 5%, bỏ nhầm câu đúng ≤ 5%", () => {
  const rows = Object.values(SNAP.quant.forecasts);
  const fields = [["volForecastPct", "biến động dự báo"], ["drawdown10Pct", "xác suất sụt mạnh"], ["volHarPct", "biến động HAR"], ["baseRatePct", "tỷ lệ nền"]];
  let right = 0, rejectRight = 0, wrong = 0, leak = 0;
  const f1 = (x) => String(x).replace(".", ",");
  for (const rec of rows) {
    const F = flattenFacts(rec);
    for (const [k, label] of fields) {
      const x = rec.row[k];
      right++; if (auditV2(`${rec.ticker} ${label} ${f1(x)}%.`, F).length) rejectRight++;
      for (const bad of [x * 100, Number((x / 100).toFixed(4)), -x, Number((x + 7.3).toFixed(1))]) {
        wrong++;
        const shown = bad < 0 ? `−${f1(-bad)}` : f1(bad);
        if (!auditV2(`${rec.ticker} ${label} ${shown}%.`, F).length) leak++;
      }
    }
  }
  assert.ok(right >= 20 && wrong >= 80);
  assert.ok(rejectRight / right <= 0.05, `bỏ nhầm ${rejectRight}/${right}`);
  assert.ok(leak / wrong <= 0.05, `lọt ${leak}/${wrong}`);
});

test("verifyAnswer: cờ tắt = đúng như cũ; cờ bật chặn số sai dấu mà bộ cũ cho qua", () => {
  const mk = (evidence) => { const b = createSourceBook({ evidence }); b.tab("risk_forecast", { ticker: "HPG" }, HPG); return b; };
  const text = "HPG có xác suất sụt mạnh −12,6% [1].";
  const off = verifyAnswer(text, mk(false), Q), on = verifyAnswer(text, mk(true), Q, { evidenceV2: true });
  assert.equal(off.sentences.length, 1, "bộ cũ để lọt (đó chính là lỗi)");
  assert.equal(on.sentences.length, 0);
  assert.equal(on.mismatch, 1);
  assert.deepEqual(verifyAnswer("HPG biến động khoảng 31,4% [1].", mk(true), Q, { evidenceV2: true }).sentences.map((s) => s.refs), [[1]]);
  // nguồn không có facts (cờ tắt khi dựng sổ) → rơi về bộ cũ dù truyền evidenceV2
  assert.equal(verifyAnswer(text, mk(false), Q, { evidenceV2: true }).sentences.length, 1);
});

test("verifyAnswer: câu trích cả nguồn ghi chú thì dùng bộ cũ (không đổi hành vi)", () => {
  const b = createSourceBook({ evidence: true });
  b.tab("risk_forecast", { ticker: "HPG" }, HPG);
  b.note({ path: "kien-thuc/x.md", heading: "Tổng quan", title: "Ghi chú", text: "Biên độ 4 điểm", type: "kien-thuc" });
  const v = verifyAnswer("HPG biến động khoảng 31,4%, biên độ 4 điểm [1][2].", b, Q, { evidenceV2: true });
  assert.equal(v.sentences.length, 1);
});

test("composeD V2: không cắt nguồn của câu đã kiểm, không để nguồn mồ côi", () => {
  const b = createSourceBook({ evidence: true });
  for (const t of ["HPG", "SSI"]) b.tab("risk_forecast", { ticker: t }, t === "HPG" ? HPG : SSI);
  const v = { sentences: [{ text: "HPG biến động 31,4%.", refs: [1] }, { text: "SSI biến động 38,9%.", refs: [2] }], dropped: [] };
  const a = composeD(v, b, { maxChars: 3000, maxSources: 1 }, { evidenceV2: true });
  assert.equal(a.sources.length, 1);
  assert.ok(!a.text.includes("SSI biến động"), "câu cần nguồn thứ 2 bị bỏ nguyên câu, không bị cắt nguồn");
  assert.match(a.text, /Đã bỏ 1 câu/);
  const long = { sentences: [{ text: "HPG biến động 31,4%.", refs: [1] }, { text: `SSI biến động 38,9% ${"x".repeat(80)}.`, refs: [2] }], dropped: [] };
  const c = composeD(long, b, { maxChars: 60, maxSources: 5 }, { evidenceV2: true });
  assert.equal(c.sources.length, 1, "câu bị cắt vì dài thì nguồn của nó không được ghi");
  const old = composeD(long, b, { maxChars: 60, maxSources: 5 });
  assert.equal(old.sources.length, 2, "bộ cũ để nguồn mồ côi (hành vi giữ nguyên khi cờ tắt)");
});

test("không hồi quy: mô hình giả hoàn hảo trên bản chụp định lượng, cờ BẬT — vẫn đủ trích nguồn, nội dung, 0 câu bị bỏ", async () => {
  const SET = parseEvalSet(fs.readFileSync(new URL("./fixtures/assistant-eval-quant.jsonl", import.meta.url), "utf8"));
  const dir = fileURLToPath(new URL("./fixtures/assistant-eval-quant/", import.meta.url));
  const vault = await loadVaultSnapshot(`${dir}vault`);
  const tools = createAssistantTools({ ...toolsFromSnapshot(SNAP), getVault: () => vault, today: () => "2026-12-18", extra: quantFromSnapshot(SNAP) });
  const TICK = ["HPG", "FPT", "VNM", "SSI", "DGC"];
  let current = null;
  const claude = { stream(params) {
    const toolTurn = params.messages.filter((m) => m.role === "user").length === 1;
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (toolTurn) return { stop_reason: "tool_use", model: "claude-test", content: current.must_cite.map((c, k) => ({ type: "tool_use", id: `t${k}`, name: c, input: c === "risk_forecast" ? { ticker: TICK.find((t) => current.question.includes(t)) } : {} })) };
      const text = `${current.must_say.join(", ")} ${current.must_cite.map((_, k) => `[${k + 1}]`).join("")}.`;
      cb?.(text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text }] };
    } };
  } };
  const run = async (evidence) => {
    const tier = createAssistantTier({ enabled: () => true, owners: () => ["eval"], tools, config: { ...assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), daily: 1000 }, log: { warn() {}, info() {}, log() {} },
      hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-18", select: () => true, first: () => true, evidence: () => evidence, auditor: { d() {} } });
    return runEval({ items: SET, ask: async (q) => { current = SET.find((x) => x.question === q); return tier.run({ question: q, userId: "eval" }); } });
  };
  const off = await run(false), on = await run(true);
  const bad = on.rows.filter((r) => !(r.cite && r.content)).map((r) => `${r.id} dropped=${r.dropped}`);
  assert.deepEqual(bad, []);
  assert.deepEqual(on.rows.map((r) => [r.id, r.cite, r.content, r.dropped]), off.rows.map((r) => [r.id, r.cite, r.content, r.dropped]), "cờ bật cho cùng kết quả như cờ tắt trên bộ đúng");
});
