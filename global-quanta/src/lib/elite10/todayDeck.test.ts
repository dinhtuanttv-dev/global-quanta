// T-194: mô hình "Việc hôm nay" trên dữ liệu thật 18/11 và trên tình huống có vào / ra / cảnh báo.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/deck-2026-11-18.json";
import type { EliteDecision } from "./decisionTypes";
import { todayModel, TODAY_ATTN_CAP } from "./todayDeck";

const d = fixture.decision as unknown as EliteDecision;

describe("todayModel", () => {
  it("dữ liệu thật 18/11: số mã giữ, tiền mặt, phiên trước, hàng chờ (tối đa 3) lấy đúng từ tài liệu quyết định", () => {
    const m = todayModel(d);
    expect(m.date).toBe(d.date);
    expect(m.kept).toBe(d.hl!.changes.kept);
    expect(m.cash).toBe(d.hl!.cash);
    expect(m.added.map((x) => x.ticker)).toEqual(d.hl!.changes.added);
    expect(m.exits.map((x) => x.ticker)).toEqual(d.hl!.changes.exits.map((x) => x.ticker));
    expect(m.next.map((x) => x.ticker)).toEqual(d.hl!.queue.slice(0, 3).map((q) => q.ticker));
    expect(m.attention.length).toBeLessThanOrEqual(TODAY_ATTN_CAP);
  });
  it("vào / ra / gần ngưỡng bán / pháp lý đỏ / cảnh báo thường: xếp pháp lý trước, gần ngưỡng sau, cảnh báo thường cuối", () => {
    const p0 = d.portfolio[0];
    const mk = (t: string, hl: Record<string, unknown>) => ({ ...p0, ticker: t, hl: { ...p0.hl!, warnings: [], exitBufferLs: 30, ...hl } });
    const dd = { ...d, portfolio: [mk("AAA", { warnings: ["Ngành chuyển sang Suy yếu"] }), mk("BBB", { exitBufferLs: 4 }), mk("CCC", { legal: { level: "red", labelVi: "Diện cảnh báo" } }), mk("DDD", {})],
      hl: { ...d.hl!, changes: { ...d.hl!.changes, added: ["NEW"], exits: [{ ticker: "OLD", weight: 0.1, since: null, code: "ls", reasonVi: "LS-v1 xuống phân vị 55", hlRank: null, lsPct: 55, taCount: 2, rrg: 1 }], toWatch: ["HOT"] } } } as unknown as EliteDecision;
    const m = todayModel(dd, [{ ticker: "XYZ", t: { label: "Vùng mua → Tăng nóng" } }]);
    expect(m.added.map((x) => x.ticker)).toEqual(["NEW"]);
    expect(m.exits[0]).toMatchObject({ ticker: "OLD", text: "LS-v1 xuống phân vị 55" });
    expect(m.attention.map((x) => x.ticker)).toEqual(["CCC", "BBB", "AAA"]);
    expect(m.attention[1].text).toBe("Cách ngưỡng bán LS 4 điểm");
    expect(m.moved.map((x) => [x.ticker, x.text])).toEqual([["HOT", "Sang bảng chờ nền"], ["XYZ", "Vùng mua → Tăng nóng"]]);
  });
});
