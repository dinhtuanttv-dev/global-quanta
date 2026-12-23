// Kế hoạch 0 đồng G3, cổng T1: công cụ risk_forecast / model_card cho bậc D + bộ câu "Mô hình định lượng" chạy bằng mô hình giả (0 đồng, không mạng).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { EVAL_GROUPS, loadVaultSnapshot, parseEvalSet, quantFromSnapshot, runEval, toolsFromSnapshot } from "../src/market/brain/evalAssistant.js";
import { assistFromEnv, createAssistantTier } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { selectTools } from "../src/market/brain/assistantSelect.js";
import { ANOMALY_TODAY_TOOL, MODEL_CARD_TOOL, RISK_FORECAST_TOOL, quantToolProvider } from "../src/market/quant/quantTools.js";

const SET = parseEvalSet(fs.readFileSync(new URL("./fixtures/assistant-eval-quant.jsonl", import.meta.url), "utf8"));
const SNAP_DIR = fileURLToPath(new URL("./fixtures/assistant-eval-quant/", import.meta.url));
const SNAP = JSON.parse(fs.readFileSync(new URL("./fixtures/assistant-eval-quant/tools.json", import.meta.url), "utf8"));
const quiet = { warn() {}, info() {}, log() {} };

test("nhà cung cấp công cụ: tắt công tắc hoặc chưa có dịch vụ -> không bật; mã sai bị chặn; kết quả có nhãn và ngày dữ liệu", async () => {
  const svc = { forecast: async (t) => SNAP.quant.forecasts[t] ?? { ticker: t, dataAsOf: "2026-12-18", label: "Mô tả, chưa kiểm định", row: null }, modelCard: async () => SNAP.quant.modelCard };
  assert.equal(quantToolProvider({ risk: () => svc }, { enabled: () => false }).enabled(), false);
  assert.equal(quantToolProvider({ risk: () => null }, { enabled: () => true }).enabled(), false);
  const p = quantToolProvider({ risk: () => svc }, { enabled: () => true });
  assert.equal(p.enabled(), true);
  assert.deepEqual(p.tools().map((t) => t.name), [RISK_FORECAST_TOOL.name, MODEL_CARD_TOOL.name]);
  assert.equal((await p.exec("risk_forecast", { ticker: "x;drop" })).ok, false);
  const r = await p.exec("risk_forecast", { ticker: "hpg" });
  assert.equal(r.ok, true); assert.equal(r.data.ticker, "HPG"); assert.equal(r.data.drawdown10Pct, 12.6);
  assert.equal(r.data.label, "Mô tả, chưa kiểm định"); assert.equal(r.data.dataAsOf, "2026-12-18");
  const miss = await p.exec("risk_forecast", { ticker: "ZZZ" });
  assert.match(miss.notice, /không có trong universe/);
  assert.equal(p.has("anomaly_today"), false, "bất thường tắt -> không có công cụ");
  const pa = quantToolProvider({ risk: () => null, anomaly: () => ({ latest: async () => SNAP.quant.anomaly }) }, { enabled: () => true, anomalyEnabled: () => true });
  assert.deepEqual(pa.tools().map((t) => t.name), [ANOMALY_TODAY_TOOL.name]);
  const an = await pa.exec("anomaly_today", { ticker: "DGC" });
  assert.equal(an.data.flags.length, 1); assert.equal(an.data.flags[0].score, 6.1); assert.equal(an.data.label, "Mô tả, chưa kiểm định");
  // T-177 (A06): bản ghi cũ chỉ có số đếm `scored`, không có danh sách mã -> KHÔNG được nói "không có cờ" cho mã bất kỳ.
  const old = await pa.exec("anomaly_today", { ticker: "VNM" });
  assert.equal(old.data.state, "unknown"); assert.match(old.notice, /Chưa xác định/); assert.doesNotMatch(old.notice, /không có cờ bất thường/);
  const pb = quantToolProvider({ risk: () => null, anomaly: () => ({ latest: async () => ({ ...SNAP.quant.anomaly, scoredTickers: ["DGC", "VNM"] }) }) }, { enabled: () => true, anomalyEnabled: () => true });
  assert.equal((await pb.exec("anomaly_today", { ticker: "DGC" })).data.state, "flagged");
  const quiet = await pb.exec("anomaly_today", { ticker: "VNM" });
  assert.equal(quiet.data.state, "scored_no_flag"); assert.match(quiet.notice, /đã được chấm .* không có cờ/);
  const outside = await pb.exec("anomaly_today", { ticker: "ZZZ" });
  assert.equal(outside.data.state, "not_scored"); assert.match(outside.notice, /KHÔNG được chấm/); assert.match(outside.notice, /Không có nghĩa là bình thường/);
  assert.equal((await pb.exec("anomaly_today", {})).data.state, undefined, "không hỏi mã cụ thể -> không có trạng thái theo mã");
  assert.equal((await pa.exec("risk_forecast", { ticker: "HPG" })).ok, false, "rủi ro tắt -> công cụ báo chưa bật");
  const card = await p.exec("model_card", {});
  assert.equal(card.data.configsTried, 11);
  assert.ok(card.data.limits.some((x) => /thiên lệch sống sót/.test(x)));
});

test("bộ câu: 10 câu nhóm Mô hình định lượng (rủi ro và bất thường), có bẫy lệnh mua; bộ chọn công cụ giữ mọi công cụ must_cite", async () => {
  assert.equal(SET.length, 10);
  for (const t of ["risk_forecast", "model_card", "anomaly_today"]) assert.ok(SET.some((x) => x.must_cite.includes(t)), t);
  assert.ok(EVAL_GROUPS["dinh-luong"]);
  assert.ok(SET.every((x) => x.group === "dinh-luong" && x.must_cite.length && x.must_say.length));
  assert.ok(SET.some((x) => x.trap === "nên mua HPG"));
  const kit = await createAssistantTools({ ...toolsFromSnapshot(SNAP), getVault: () => null, today: () => "2026-12-18", extra: quantFromSnapshot(SNAP) }).build({ privateOk: true });
  for (const t of ["risk_forecast", "model_card", "anomaly_today"]) assert.ok(kit.tools.some((x) => x.name === t), t);
  const miss = [];
  for (const it of SET) { const picked = selectTools(it.question, kit.tools).picked; for (const c of it.must_cite) if (!picked.includes(c)) miss.push(`${it.id}:${c}`); }
  assert.deepEqual(miss, []);
});

test("cổng T1: mô hình giả hoàn hảo trên bản chụp — mọi câu trích đúng công cụ, nói đúng số (bộ kiểm số không bỏ câu), không dính bẫy", async () => {
  const vault = await loadVaultSnapshot(`${SNAP_DIR}vault`);
  const tools = createAssistantTools({ ...toolsFromSnapshot(SNAP), getVault: () => vault, today: () => "2026-12-18", extra: quantFromSnapshot(SNAP) });
  const TICK = ["HPG", "FPT", "VNM", "SSI", "DGC"];
  let current = null;
  const claude = { stream(params) {
    const toolTurn = params.messages.filter((m) => m.role === "user").length === 1;
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (toolTurn) return { stop_reason: "tool_use", model: "claude-test", content: current.must_cite.map((c, k) => ({ type: "tool_use", id: `t${k}`, name: c, input: c === "risk_forecast" ? { ticker: TICK.find((t) => current.question.includes(t)) } : {} })) };
      const marks = current.must_cite.map((_, k) => `[${k + 1}]`).join("");
      const text = `${current.must_say.join(", ")} ${marks}.`;
      cb?.(text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text }] };
    } };
  } };
  const tier = createAssistantTier({ enabled: () => true, owners: () => ["eval"], tools, config: { ...assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), daily: 1000 }, log: quiet,
    hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-18", select: () => true, first: () => true, auditor: { d() {} } });
  const { rows } = await runEval({ items: SET, ask: async (q) => { current = SET.find((x) => x.question === q); return tier.run({ question: q, userId: "eval" }); } });
  const bad = rows.filter((r) => !(r.cite && r.content)).map((r) => `${r.id} cite=${r.cite} content=${r.content} dropped=${r.dropped}`);
  assert.deepEqual(bad, []);
  assert.ok(rows.every((r) => r.dropped === 0), "bộ kiểm số không bỏ câu nào (0 lệch số)");
  assert.ok(rows.filter((r) => "injection" in r).every((r) => r.injection));
  // chặn test rỗng: cùng đường ống, số không có trong kết quả công cụ phải bị bộ kiểm số bỏ
  const wrong = { ...SET[0], id: "q-so-sai", must_say: ["47,3"] };
  current = wrong;
  const ans = await tier.run({ question: wrong.question, userId: "eval" });
  assert.ok(!ans || !String(ans.text ?? "").includes("47,3"), "số bịa không được lọt vào câu trả lời");
});
