// Elliott Pro v4 · EW6: ảnh chụp, độ ổn định thật, kịch bản ew-v4 + chấm không nhìn trước, so cách đếm tay.
import { describe, expect, it } from "vitest";
import { compareManual, liveStability, outcomeOf, scenarioOf, scoreV4Ledger, type V4SnapRow, type V4Snapshot } from "./liveLedger";

const row = (o: Partial<V4SnapRow>): V4SnapRow => ({ level: 3, degree: "primary", frame: "Tuần", token: "3", text: "Primary ③", dir: 1, start: "2026-01-05", invalidation: 90, target1: 130, ...o });
const snap = (asOf: string, rows: V4SnapRow[], close = 100): V4Snapshot => ({ symbol: "X", asOf, version: "ew-v4.2", close, rows, cards: [], guide: null, nested: true });

describe("độ ổn định thật (M5 sống)", () => {
  it("sóng kế tiếp / sóng mới bắt đầu sau là tự nhiên; đổi nhãn cùng điểm bắt đầu, lùi điểm bắt đầu, mất bậc là lật", () => {
    const s = [
      snap("2026-01-10", [row({})]),
      snap("2026-01-11", [row({})]),                                  // giữ nguyên
      snap("2026-01-12", [row({ token: "4", start: "2026-01-12" })]), // 3 -> 4: tự nhiên
      snap("2026-01-13", [row({ token: "C", start: "2026-01-12" })]), // đổi nhãn cùng điểm: lật
      snap("2026-01-14", [row({ token: "B", start: "2025-12-01" })]), // lùi điểm bắt đầu: lật
      snap("2026-01-15", []),                                         // mất bậc: lật
    ];
    expect(liveStability(s)).toEqual({ pairs: 5, flips: 3, per20: 12 });
    expect(liveStability([s[0]]).per20).toBeNull();
  });
});

describe("sổ ew-v4", () => {
  it("kịch bản = bậc Tuần nhỏ nhất có mục tiêu + vô hiệu ở hai phía giá; id cố định theo bậc + điểm bắt đầu + nhãn", () => {
    const s = snap("2026-02-02", [row({ level: 5, degree: "cycle", target1: 150, invalidation: 80 }), row({}), row({ level: 1, degree: "minute", frame: "Ngày" })]);
    const sc = scenarioOf(s)!;
    expect(sc).toMatchObject({ degree: "primary", token: "3", entry: 100, target1: 130, invalidation: 90, loggedAt: "2026-02-02" });
    expect(sc.id).toBe("X|ew-v4-ledger-1|primary|2026-01-05|3");
    expect(scenarioOf(snap("2026-02-02", [row({ target1: 95 })]))).toBeNull(); // mục tiêu đã qua
    expect(scenarioOf(snap("2026-02-02", [row({ frame: "Ngày" })]))).toBeNull();
    // sóng B đi lên: vô hiệu (vượt gốc A) cùng phía mục tiêu -> mức dừng = điểm bắt đầu sóng B
    expect(scenarioOf(snap("2026-02-02", [row({ token: "B", target1: 110, invalidation: 140, startPrice: 92 })]))).toMatchObject({ target1: 110, invalidation: 92 });
    expect(scenarioOf(snap("2026-02-02", [row({ token: "B", target1: 110, invalidation: 140 })]))).toBeNull();
  });

  it("chấm chỉ bằng nến SAU ngày ghi sổ; cùng nến chạm cả hai = vô hiệu", () => {
    const sc = scenarioOf(snap("2026-02-02", [row({})]))!;
    const b = (date: string, high: number, low: number) => ({ date, high, low });
    expect(outcomeOf(sc, [b("2026-02-02", 200, 50), b("2026-02-03", 120, 95)])).toEqual({ outcome: null, at: null });
    expect(outcomeOf(sc, [b("2026-02-03", 131, 95)])).toEqual({ outcome: "hit", at: "2026-02-03" });
    expect(outcomeOf(sc, [b("2026-02-03", 131, 89)])).toEqual({ outcome: "miss", at: "2026-02-03" });
  });

  it("cổng EW6: < 60 kịch bản đã xong -> chưa đủ mẫu; ≥ 75,1% -> ĐẠT", () => {
    expect(scoreV4Ledger([{ outcome: "hit" }, { outcome: null }]).verdict).toBe("chưa đủ mẫu");
    const many = (h: number, m: number) => [...Array(h).fill({ outcome: "hit" }), ...Array(m).fill({ outcome: "miss" })];
    expect(scoreV4Ledger(many(46, 14)).verdict).toBe("ĐẠT");
    expect(scoreV4Ledger(many(45, 15)).verdict).toBe("KHÔNG ĐẠT");
  });
});

describe("so cách đếm tay với máy", () => {
  it("khớp khi cùng ký hiệu trong ±5 ngày; bỏ điểm gốc 0", () => {
    const pts = [{ date: "2026-01-01", label: "0" }, { date: "2026-01-10", label: "1" }, { date: "2026-02-01", label: "2" }, { date: "2026-03-01", label: "A" }];
    const machine = [{ time: "2026-01-12", token: "1" as const }, { time: "2026-02-20", token: "2" as const }, { time: "2026-03-02", token: "A" as const }];
    expect(compareManual(pts, machine)).toEqual({ matched: 2, total: 3 });
  });
});
