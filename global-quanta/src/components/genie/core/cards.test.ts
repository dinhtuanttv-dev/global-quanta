// @vitest-environment node
// A1 (docs/than-den/07 §3): hợp đồng thẻ genie-card-1 — kiểm từng thẻ, bỏ thẻ sai, bảng nhãn đủ 5 loại.
import { describe, expect, it } from "vitest";
import { EVIDENCE_VI, MAX_CARDS, evidenceVi, freshnessVi, parseCards } from "./cards";
import { EVIDENCE_KINDS } from "./types";

const ticker = () => ({
  kind: "ticker", version: "genie-card-1", ticker: "FPT", asOf: "2026-12-16", sessionsBehind: 0, placeVi: "Danh mục Elite HL", close: 101500,
  rows: [
    { id: "hl", labelVi: "Elite HL", valueVi: "Hạng 3", evidence: "exploratory" },
    { id: "cash-gate", labelVi: "Cổng tiền mặt", valueVi: "CG-r1", evidence: "failed", noteVi: "Không đạt kiểm định" },
  ],
  risk: { kind: "stop", textVi: "Mức dừng 95.000 đ, cách giá 6,4%" },
  sources: [{ id: "elite-decision", labelVi: "Elite HL phiên 16/12", asOf: "2026-12-16" }],
  focus: { tab: "tong-quan", ticker: "FPT" },
});
const market = () => ({
  kind: "market", version: "genie-card-1", asOf: "2026-12-16T07:45:00.000Z",
  rows: [{ id: "vnindex", labelVi: "VN-Index", valueVi: "1.280,55 (+0,42%)", evidence: "evidence" }],
  sources: [{ id: "market-topbar", labelVi: "Topbar thị trường", asOf: null }], focus: { tab: "tong-quan" },
});

describe("parseCards", () => {
  it("nhận thẻ mã và thẻ thị trường đúng hợp đồng, giữ nguyên số đã định dạng", () => {
    const out = parseCards([ticker(), market()]);
    expect(out.map((c) => c.kind)).toEqual(["ticker", "market"]);
    expect(out[0].rows[1]).toMatchObject({ evidence: "failed", valueVi: "CG-r1" });
  });
  it("không phải mảng (Gateway cũ / công tắc tắt) → rỗng, không ném lỗi", () => {
    for (const x of [undefined, null, {}, "x", 1]) expect(parseCards(x)).toEqual([]);
  });
  it("bỏ từng thẻ sai, giữ thẻ đúng", () => {
    const bad = [
      { ...ticker(), version: "genie-card-0" },
      { ...ticker(), ticker: "fpt" },
      { ...ticker(), close: Number.NaN },
      { ...ticker(), close: -1 },
      { ...ticker(), rows: [] },
      { ...ticker(), sources: [] },
      { ...ticker(), rows: [{ id: "x", labelVi: "X", valueVi: "1", evidence: "confident" }] },
      { ...ticker(), rows: [{ id: "x", labelVi: "X", valueVi: "1" }] },
      { ...ticker(), focus: { tab: "javascript:alert(1)" } },
      { ...ticker(), confidence: 0.8, kind: "score" },
    ];
    const out = parseCards([...bad, market()]);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("market");
  });
  it("tối đa MAX_CARDS thẻ", () => {
    expect(parseCards(Array.from({ length: MAX_CARDS + 3 }, ticker))).toHaveLength(MAX_CARDS);
  });
});

describe("bảng nhãn bằng chứng (R44)", () => {
  it("đủ mọi loại, mỗi loại một chữ riêng; heuristic / failed không thành THĂM DÒ", () => {
    expect(Object.keys(EVIDENCE_VI).sort()).toEqual([...EVIDENCE_KINDS].sort());
    expect(new Set(Object.values(EVIDENCE_VI)).size).toBe(EVIDENCE_KINDS.length);
    expect(evidenceVi("failed")).toBe("KHÔNG ĐẠT");
    expect(evidenceVi("heuristic")).toBe("QUY TẮC KINH NGHIỆM");
    expect(evidenceVi("exploratory")).toBe("THĂM DÒ");
  });
});

describe("freshnessVi (R48)", () => {
  it("đúng phiên / chậm phiên / không rõ", () => {
    expect(freshnessVi("2026-12-16", 0)).toEqual({ textVi: "Đóng cửa phiên 16/12", stale: false });
    expect(freshnessVi("2026-12-15", 1)).toEqual({ textVi: "Đóng cửa phiên 15/12 · chậm 1 phiên", stale: true });
    expect(freshnessVi(null, 0).stale).toBe(true);
  });
});
