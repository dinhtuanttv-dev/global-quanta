// T-191 (D3/R36, docs/than-den/04_BO_NAO_THAN_DEN.md mục 8): trước khi gỡ khung "Hỏi đáp Elite 10", Thần Đèn (bậc D) phải còn đủ CÔNG CỤ của khung cũ
// và bộ chọn công cụ (A2) phải cấp đúng công cụ cho 5 câu gợi ý của khung cũ. Kiểm tính sẵn sàng của công cụ, KHÔNG kiểm chất lượng câu trả lời (cần mô hình thật).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { ELITE_TOOL_SPECS, ELITE_CHAT_GUIDELINES } from "../src/market/elite/chatTools.js";
import { selectTools } from "../src/market/brain/assistantSelect.js";
import { routesFromSnapshot, toolsFromSnapshot } from "../src/market/brain/evalAssistant.js";

const SNAP = JSON.parse(fs.readFileSync(new URL("./fixtures/assistant-eval-multi/tools.json", import.meta.url), "utf8"));
// Bộ công cụ bậc D như Gateway: nhóm elite_* thật + sổ đường dữ liệu (A1) như bộ chấm Nhiều nguồn.
const build = () => createAssistantTools({ ...toolsFromSnapshot(SNAP), sources: { ...toolsFromSnapshot(SNAP).sources, elite: () => ({ anthropic: ELITE_TOOL_SPECS, guidelines: ELITE_CHAT_GUIDELINES }) }, getVault: () => null, today: () => "2026-12-19", routes: routesFromSnapshot(SNAP) }).build({ privateOk: true });

// 5 câu gợi ý của khung Hỏi đáp Elite 10 (EliteAiRoom.tsx ELITE_SUGGESTIONS) và công cụ tối thiểu mỗi câu cần.
const SUGGESTIONS = [
  ["Danh mục chính thức hôm nay gồm những mã nào, vì sao được chọn, tỷ lệ tiền mặt bao nhiêu và độ tin cậy đến đâu?", ["elite_decision"]],
  ["Tín hiệu nào đang có trọng số trong Điểm Elite và vì sao các tín hiệu khác không có?", ["elite_evidence"]],
  ["Phân tích định lượng HPG: hạng Elite, tín hiệu bậc A/B, bối cảnh ngành thế giới và rủi ro.", ["elite_ticker"]],
  ["Sổ theo dõi tiến của danh mục chính thức đang cho kết quả thế nào, và cách chấm có giới hạn gì?", ["elite_decision"]],
  ["Vì sao RVOL cao lại là tín hiệu ngược chiều theo engine bằng chứng?", ["elite_evidence"]],
];

test("R36: bậc D còn đủ công cụ của khung Hỏi đáp Elite 10 (elite_*, catalyst_*, lịch xúc tác vĩ mô)", async () => {
  const kit = await build();
  const names = new Set(kit.tools.map((t) => t.name));
  const need = ["elite_decision", "elite_evidence", "elite_ticker", "catalyst_overview", "catalyst_sector", "catalyst_ticker", "macro_catalyst_calendar"];
  assert.deepEqual(need.filter((n) => !names.has(n)), []);
  assert.ok(names.size > 20, `bộ công cụ phải đủ lớn để bộ chọn có tác dụng (đo được ${names.size})`);
});

test("R36: bộ chọn công cụ (A2) giữ đúng công cụ cho 5 câu gợi ý cũ, và thật sự lọc bớt (không gửi cả bộ)", async () => {
  const kit = await build();
  for (const [q, must] of SUGGESTIONS) {
    const s = selectTools(q, kit.tools);
    assert.ok(s.trimmed === true, `bộ chọn phải lọc bớt: ${q.slice(0, 40)}`);
    assert.deepEqual(must.filter((m) => !s.picked.includes(m)), [], `thiếu công cụ cho: ${q.slice(0, 50)}`);
  }
});
