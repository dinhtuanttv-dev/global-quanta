// @vitest-environment node
// PA4: bản nháp cảnh báo từ setup Price Action — chiều mức, cờ close, vai trò theo trạng thái setup.
import { describe, expect, it } from "vitest";
import { paAlertDraft, paAlertRoles } from "./alerts.ts";
import { analyzeMarketPriceAction } from "./market.ts";
import { paParityBars } from "./paParityFixture.ts";
import { setupLevelsConsistent } from "./view.ts";
import type { PASetup } from "./types.ts";

const all: PASetup[] = Array.from({ length: 20 }, (_, k) => k + 1).flatMap((seed) => {
  const bars = paParityBars(seed, 20_000);
  return analyzeMarketPriceAction({ bars, ticker: "XYZ", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", closed: true })!.setups;
});

describe("paAlertRoles", () => {
  it("đang chờ -> kích hoạt + cắt lỗ; đã kích hoạt -> chỉ cắt lỗ; vô hiệu / hết hạn -> không", () => {
    const by = (st: PASetup["state"]) => all.filter((s) => s.state === st);
    for (const st of ["forming", "triggered", "invalidated", "expired"] as const) expect(by(st).length).toBeGreaterThan(0);
    for (const s of by("forming")) expect(paAlertRoles(s)).toEqual(["trigger", "stop"]);
    for (const s of by("triggered")) expect(paAlertRoles(s)).toEqual(["stop"]);
    for (const s of [...by("invalidated"), ...by("expired")]) expect(paAlertRoles(s)).toEqual([]);
  });
});

describe("paAlertDraft", () => {
  it("mua: kích hoạt ≥, cắt lỗ ≤; bán: kích hoạt ≤, cắt lỗ ≥; luôn theo giá đóng cửa, khung Ngày", () => {
    let bull = 0, bear = 0;
    for (const s of all.filter((x) => x.state === "forming" && setupLevelsConsistent(x))) {
      const t = paAlertDraft(s, "trigger")!, st = paAlertDraft(s, "stop")!;
      const up = s.direction === "bullish";
      if (up) bull++; else bear++;
      expect(t.condition).toEqual({ type: "level", price: s.entryReference, side: up ? "above" : "below", close: true });
      expect(st.condition).toEqual({ type: "level", price: s.invalidationLevel, side: up ? "below" : "above", close: true });
      expect([t.kind, t.timeframe, st.kind, st.timeframe]).toEqual(["price", "D", "price", "D"]);
      expect(t.label).toMatch(up ? /^Price Action · mua .* đóng cửa vượt kích hoạt/ : /^Price Action · bán .* đóng cửa thủng kích hoạt/);
      expect(st.label).toMatch(up ? /đóng cửa thủng cắt lỗ/ : /đóng cửa vượt cắt lỗ/);
      // Mức hợp lệ: cảnh báo kích hoạt và cắt lỗ ở hai phía khác nhau của nhau
      expect(up ? t.condition.type === "level" && st.condition.type === "level" && st.condition.price < t.condition.price
        : t.condition.type === "level" && st.condition.type === "level" && st.condition.price > t.condition.price).toBe(true);
    }
    expect(bull).toBeGreaterThan(0);
    expect(bear).toBeGreaterThan(0);
  });
  it("thiếu mức -> null", () => {
    const s = { ...all[0], entryReference: null, invalidationLevel: null } as PASetup;
    expect(paAlertDraft(s, "trigger")).toBeNull();
    expect(paAlertDraft(s, "stop")).toBeNull();
  });
});
