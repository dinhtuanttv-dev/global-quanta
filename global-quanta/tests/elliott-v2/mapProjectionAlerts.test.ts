// Elliott Pro v5 · T-227 — "Theo dõi" một phương án chiếu: 3 cảnh báo (kích hoạt theo ĐÓNG CỬA · mục tiêu · vô hiệu), đổi đúng đơn vị giá.
import { describe, expect, it, vi } from "vitest";

vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true");
vi.stubEnv("VITE_MARKET_API_BASE_URL", "https://gw.test");
const { alertsForProjection } = await import("../../src/components/MainTabs/TaVnIndex/ElliottMapPanel");
const { hardInvalidation } = await import("../../src/lib/quant-core/elliott/v5");
import type { StructNode, WaveCount } from "../../src/lib/quant-core/elliott/v5";

const leg = (a: [string, number], b: [string, number], complete = true): StructNode => ({ level: 0, degree: "minor", kind: "leg", pattern: null, label: "", token: null,
  dir: b[1] >= a[1] ? 1 : -1, start: { time: a[0], price: a[1] }, end: { time: b[0], price: b[1] }, complete, children: [] });
// Xung lực tăng đã xong sóng 1 (100 -> 150), sóng 2 (-> 120); chiếu sóng 3.
const s: StructNode = { level: 1, degree: "intermediate", kind: "motive", pattern: "IM", label: "", token: null, dir: 1, start: { time: "2024-01-01", price: 100 }, end: { time: "2024-02-10", price: 120 },
  complete: false, children: [leg(["2024-01-01", 100], ["2024-01-20", 150]), leg(["2024-01-20", 150], ["2024-02-10", 120])] };
const c0: WaveCount = { id: "X|eng|intermediate|IM|2024-01-01", symbol: "X", frame: "D", source: "engine", title: "Xung lực", rootDegree: "intermediate", structure: s,
  createdAt: "2024-02-10", keptAt: "2024-02-10", status: "developing", rank: 1, pinned: false, hardInvalidation: null, projections: [] };
const count: WaveCount = { ...c0, hardInvalidation: hardInvalidation(c0) };
const p = { id: "p1", countId: count.id, workStart: "2024-01-01", steps: [{ wave: "3", form: "straight", price: 201, ratio: 1.62 }], createdAt: "2024-02-11", visible: true, follow: false, note: "" };

describe("alertsForProjection", () => {
  it("sóng 3 đi lên: kích hoạt = ĐÓNG CỬA vượt cuối sóng 1; mục tiêu = mức chiếu; vô hiệu = thủng gốc sóng 3 — mọi giá × px", () => {
    const a = alertsForProjection(count, p, "FPT", 1000);
    expect(a.map((x) => x.kind)).toEqual(["channel", "target", "invalidation"]);
    expect(a[0].condition).toEqual({ type: "level", price: 150_000, side: "above", close: true });
    expect(a[1].condition).toEqual({ type: "level", price: 201_000, side: "above" });
    expect(a[2].condition).toEqual({ type: "level", price: 120_000, side: "below" });
    for (const x of a) { expect(x.symbol).toBe("FPT"); expect(x.timeframe).toBe("D"); expect(x.oneShot).toBe(true); expect(x.enabled).toBe(true); }
    expect(a[0].label).toMatch(/kích hoạt — đóng cửa vượt 150\.000/);
  });
  it("không dựng được (sai sóng làm việc / px không hợp lệ) -> [] (nút không hiện)", () => {
    expect(alertsForProjection(count, { ...p, workStart: "1999-01-01" }, "FPT", 1000)).toEqual([]);
    expect(alertsForProjection(count, p, "FPT", 0)).toEqual([]);
  });
});
