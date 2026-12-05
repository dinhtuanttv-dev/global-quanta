import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { nearestActiveOb } from "./obNote";
import { EMPTY_SMC, type ObMapView, type SmcState } from "./AnalysisController";
import type { OhlcvBar } from "./types";
import { SmcObNote } from "../../components/MainTabs/TaVnIndex/SmcObOverlay";

// Nến biên độ cố định 2 -> ATR(14) = 2.
const bars = (close: number): OhlcvBar[] => Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`.slice(0, 10), open: close, high: close + 1, low: close - 1, close, volume: 1 }));
const ob = (o: Partial<ObMapView>): ObMapView => ({ date: "2026-11-05", confirmedDate: "2026-11-08", type: "bullish", top: 98, bottom: 96, mitigated: false, mitigatedAt: null, status: "ACTIVE", kind: "BOS", endDate: null, broken: false, ...o });

describe("nearestActiveOb (SM4a)", () => {
  it("chọn OB còn hiệu lực gần giá nhất; bỏ OB đã thủng / hết hạn", () => {
    const map = [
      ob({ top: 98, bottom: 96 }),                                                   // dưới giá 2 điểm = 1 ATR
      ob({ type: "bearish", top: 110, bottom: 106, date: "2026-11-10" }),            // trên giá 6 = 3 ATR
      ob({ top: 100, bottom: 99, status: "BREAKER", endDate: "2026-11-20", broken: true }), // đã thủng -> bỏ
    ];
    const n = nearestActiveOb(map, bars(100))!;
    expect(n.ob.top).toBe(98);
    expect(n.position).toBe("below");
    expect(n.distAtr).toBeCloseTo(1, 6);
    expect(nearestActiveOb([map[1]], bars(100))!).toMatchObject({ position: "above" });
    expect(nearestActiveOb([map[1]], bars(100))!.distAtr).toBeCloseTo(3, 6);
  });

  it("giá trong vùng -> khoảng cách 0; hoà thì lấy OB xác nhận muộn hơn", () => {
    const a = ob({ top: 101, bottom: 99, confirmedDate: "2026-11-08" });
    const b = ob({ top: 102, bottom: 98, confirmedDate: "2026-11-15", status: "MITIGATED", mitigated: true });
    const n = nearestActiveOb([a, b], bars(100))!;
    expect([n.position, n.distAtr, n.ob.confirmedDate]).toEqual(["inside", 0, "2026-11-15"]);
  });

  it("không có OB còn hiệu lực / không có nến -> null", () => {
    expect(nearestActiveOb([ob({ endDate: "2026-11-20", status: "EXPIRED" })], bars(100))).toBeNull();
    expect(nearestActiveOb([ob({})], [])).toBeNull();
  });
});

describe("SmcObNote — khối Smart Note", () => {
  const smc: SmcState = { ...EMPTY_SMC, obMap: [ob({})], obCounts: { active: 1, mitigated: 0, breaker: 2, expired: 1 } };
  it("hiện vùng, vị trí theo ATR, đếm OB, nhãn MÔ TẢ; không có %  ngoài ghi chú kết quả kiểm định", () => {
    const html = renderToStaticMarkup(<SmcObNote smc={smc} bars={bars(100)} timeframe="D" onDraw={() => {}} />);
    expect(html).toContain("OB tăng");
    expect(html).toContain("dưới giá 1,0 ATR");
    expect(html).toContain("chưa chạm");
    expect(html).toContain("MÔ TẢ");
    expect(html).toContain("1 OB còn hiệu lực · 2 đã thủng · 1 hết hạn");
    expect(html).toContain('data-testid="smart-note-ob-draw"');
    const body = html.match(/data-testid="smart-note-ob-body">(.*?)<\/div>/)![1];
    expect(body).not.toMatch(/%/);
  });
  it("không có OB -> thông báo, không có nút vẽ", () => {
    const html = renderToStaticMarkup(<SmcObNote smc={EMPTY_SMC} bars={bars(100)} timeframe="W" onDraw={() => {}} />);
    expect(html).toContain("Không có Order Block còn hiệu lực trong khung W");
    expect(html).not.toContain("smart-note-ob-draw");
  });
});
