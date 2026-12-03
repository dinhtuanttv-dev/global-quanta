// Elliott Pro v4 · EW6: ảnh chụp, độ ổn định thật, kịch bản ew-v4 + chấm không nhìn trước, so cách đếm tay.
import { describe, expect, it } from "vitest";
import { basisFactor, compareManual, liveStability, outcomeOf, scenarioOf, scoreV4Ledger, type V4SnapRow, type V4Snapshot } from "./liveLedger";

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

  it("T-003 #2: chuỗi giá điều chỉnh bị dựng lại sau sự kiện quyền -> MT1 / mức dừng quy về cơ sở giá mới", () => {
    const sc = scenarioOf(snap("2026-02-02", [row({})]))!; // entry 100 · MT1 130 · dừng 90
    const c = (date: string, high: number, low: number, close: number) => ({ date, high, low, close });
    // Chia tách 2:1 sau ngày ghi sổ: cả chuỗi (kể cả nến ngày ghi sổ) giờ ở cơ sở 1/2 -> trước đây bị chấm "miss" sai.
    const split = [c("2026-01-30", 51, 49, 50), c("2026-02-02", 51, 49, 50), c("2026-02-03", 52, 48, 50)];
    expect(basisFactor(sc, split)).toBe(0.5);
    expect(outcomeOf(sc, split)).toEqual({ outcome: null, at: null, adj: 0.5 }); // dừng 45, MT1 65 -> vẫn mở
    expect(outcomeOf(sc, [...split, c("2026-02-04", 66, 50, 65)])).toEqual({ outcome: "hit", at: "2026-02-04", adj: 0.5 });
    expect(outcomeOf(sc, [...split, c("2026-02-04", 50, 44, 45)])).toEqual({ outcome: "miss", at: "2026-02-04", adj: 0.5 });
    // Cổ tức tiền 3%: chuỗi điều chỉnh giảm 3% -> dừng 87,3; nến thấp nhất 88 không còn là vô hiệu.
    const div = [c("2026-02-02", 98, 96, 97), c("2026-02-03", 100, 88, 95)];
    expect(outcomeOf(sc, div)).toEqual({ outcome: null, at: null, adj: 0.97 });
    // Làm tròn giá (≤ 0,2%) hoặc thiếu nến ngày ghi sổ / thiếu close -> giữ nguyên cơ sở.
    expect(basisFactor(sc, [c("2026-02-02", 101, 99, 100.01)])).toBe(1);
    expect(basisFactor(sc, [c("2026-02-03", 101, 99, 50)])).toBe(1);
    expect(basisFactor(sc, [{ date: "2026-02-02" }])).toBe(1);
    // Nến ngày ghi sổ thiếu (nghỉ lễ / khoảng trống) -> dùng nến cuối trước đó.
    expect(basisFactor(sc, [c("2026-01-30", 51, 49, 50), c("2026-02-05", 52, 48, 50)])).toBe(0.5);
  });

  it("T-003 #9: chỉ 'hit' / 'miss' được tính là đã kết thúc", () => {
    const rows = [...Array(46).fill({ outcome: "hit" }), ...Array(13).fill({ outcome: "miss" }), { outcome: "pending" }] as { outcome: "hit" | "miss" | null }[];
    expect(scoreV4Ledger(rows)).toMatchObject({ closed: 59, verdict: "chưa đủ mẫu" });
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
