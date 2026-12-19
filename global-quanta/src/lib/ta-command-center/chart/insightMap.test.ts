// @vitest-environment node
// T-066 PR4: gắn nhãn bằng chứng / "chưa rõ hướng" từ `map` của Gateway. Không có `map` -> không đổi gì.
import { describe, expect, it } from "vitest";
import { attachMapEvidence, EVIDENCE_VI, UNCLEAR_VI, type InsightMapDoc } from "./insightMap";
import { selectInsightPattern } from "./pringInsightFocus";
import { insightDetailSceneItems } from "./pringInsightDetail";
import type { PringInsightShape } from "./pringScene";
import type { SceneItem } from "./scene";

const base = (o: Partial<PringInsightShape>): PringInsightShape => ({
  key: "K", kind: "forming", type: "RECTANGLE", label: "Chữ nhật", dir: "bull", role: "continuation", stateLabel: "Đang hình thành",
  startDate: "2026-09-01", endDate: "2026-09-09", points: [{ name: "Đỉnh 1", date: "2026-09-01", price: 14 }, { name: "Đáy 1", date: "2026-09-03", price: 10 }],
  lines: [{ name: "Biên trên", p0: 14, p1: 14, d0: "2026-09-01", d1: "2026-09-09" }], breakout: null, failLevel: null, targets: [16],
  levelNow: 14, distancePct: -1, invalidation: 10, apexBarsAhead: null, scenario: { trigger: 14, target: 16, invalidation: 10 }, ...o,
});
const MAP: InsightMapDoc = { v: 1, items: [
  { id: "pring|D|RECT", tf: "D", direction: "unclear", evidence: { level: "engine-match", note: "" } },
  { id: "pring|D|OTHER", tf: "D", direction: "up", evidence: { level: "unverified", note: "" } },
  { id: "pring|W|RECT", tf: "W", direction: "up", evidence: { level: "unverified", note: "" } },
] };

describe("attachMapEvidence", () => {
  it("không có map (cờ tắt) hoặc map rỗng -> trả ĐÚNG mảng đầu vào, không đổi gì", () => {
    const ps = [base({ key: "RECT" })];
    expect(attachMapEvidence(ps, undefined, "D")).toBe(ps);
    expect(attachMapEvidence(ps, null, "D")).toBe(ps);
    expect(attachMapEvidence(ps, { v: 1, items: [] }, "D")).toBe(ps);
  });
  it("gắn evidence + unclear theo khoá pring|tf|key, tách theo khung, không sửa mảng gốc, hình không khớp giữ nguyên", () => {
    const a = base({ key: "RECT" }), b = base({ key: "NONE" });
    const d = attachMapEvidence([a, b], MAP, "D");
    expect(d[0]).toMatchObject({ evidence: "engine-match", unclear: true });
    expect(d[1]).toBe(b);
    expect(a.evidence).toBeUndefined();
    expect(attachMapEvidence([a], MAP, "W")[0]).toMatchObject({ evidence: "unverified", unclear: false });
  });
});

describe("chọn mô hình: 'chưa rõ hướng' không được coi là tiếp diễn", () => {
  const unclearForming = base({ key: "U", unclear: true }); // role vẫn "continuation" do engine, nhưng chưa rõ hướng
  const confirmedCont = base({ key: "C", kind: "confirmed", confirmDate: "2026-08-01", scenario: undefined, outcome: null, breakout: { date: "2026-07-30", price: 14 } });
  it("trước đây (không có nhãn) tiếp diễn đang hình thành có kịch bản đứng đầu; có nhãn 'chưa rõ hướng' thì nhường mô hình đã xác nhận tiếp diễn", () => {
    expect(selectInsightPattern([base({ key: "U" }), confirmedCont])?.key).toBe("U");
    expect(selectInsightPattern([unclearForming, confirmedCont])?.key).toBe("C");
  });
  it("khoá người dùng chọn vẫn thắng", () => {
    expect(selectInsightPattern([unclearForming, confirmedCont], "U")?.key).toBe("U");
  });
});

describe("nhãn tên mô hình trên chart", () => {
  const bars = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10"].map((date, i) => ({ date, open: 10 + i, high: 11 + i, low: 9 + i, close: 10 + i, volume: 1 }));
  const nameOf = (shape: PringInsightShape) => (insightDetailSceneItems(bars, shape).items.find((x: SceneItem) => x.kind === "text" && x.dy === -22) as Extract<SceneItem, { kind: "text" }>).label.text;
  it("không có nhãn: giữ nguyên 'tên · vai trò'", () => { expect(nameOf(base({}))).toBe("Chữ nhật · tiếp diễn"); });
  it("chưa rõ hướng + chưa đối chiếu: ghi rõ cả hai (mô hình vẫn được vẽ)", () => {
    expect(nameOf(base({ unclear: true, evidence: "unverified" }))).toBe(`Chữ nhật · ${UNCLEAR_VI} · ${EVIDENCE_VI.unverified}`);
    expect(nameOf(base({ evidence: "engine-match", role: "reversal" }))).toBe(`Chữ nhật · đảo chiều · ${EVIDENCE_VI["engine-match"]}`);
  });
});
