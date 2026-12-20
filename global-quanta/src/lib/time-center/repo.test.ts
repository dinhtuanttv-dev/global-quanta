
import { describe, expect, it } from "vitest";
import {
  describe as describeSeason,
  monthlyReturns,
} from "../../../backend/src/market/seasonality/monthly.js";
import {
  isAuctionPhase,
  phaseOf,
} from "../../../backend/src/market/flowDefs.js";

describe("Hợp đồng mô-đun JavaScript dùng chung", () => {
  it("monthlyReturns giữ tháng hoàn tất và tách MTD", () => {
    const out = monthlyReturns([
      { date: "2024-01-31", close: 100 },
      { date: "2024-02-29", close: 110 },
      { date: "2024-03-01", close: 121 },
    ], { asOf: "2024-03-01" });

    expect(out.returns.get("2024-02")).toBeCloseTo(0.1);
    expect(out.returns.has("2024-03")).toBe(false);
    expect(out.mtd?.r).toBeCloseTo(0.1);
  });

  it("describe bỏ số không hữu hạn", () => {
    const r = describeSeason([1, 2, 3, NaN]);

    expect(r.n).toBe(3);
    expect(r.median).toBe(2);
  });

  it("phaseOf và isAuctionPhase giữ quy ước của Gateway", () => {
    expect(phaseOf("HOSE", 555, "2024-04-19")).toBe("ATO");
    expect(phaseOf("HNX", 886, "2024-04-19")).toBe("PLO");
    expect(phaseOf("UPCOM", 900, "2024-04-19")).toBe("LO");
    expect(isAuctionPhase("PLO")).toBe(true);
    expect(isAuctionPhase("LO")).toBe(false);
  });
});
