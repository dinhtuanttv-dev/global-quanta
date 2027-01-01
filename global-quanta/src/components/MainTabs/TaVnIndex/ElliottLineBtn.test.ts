import { describe, expect, it } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const all = { elliottPanelV2: true, elliottMap: true, elliottV52: true, elliottV53: true, elliottOfficial: true, elliottStyle: true, elliottClear: true };

describe("EW-66: cờ elliottLineBtn", () => {
  it("chỉ bật khi có cờ riêng và đủ các cờ trước", () => {
    expect(parseMarketFeatures({ ...all, elliottLineBtn: true }).elliottLineBtn).toBe(true);
    expect(parseMarketFeatures(all).elliottLineBtn).toBe(false);
    expect(parseMarketFeatures({ ...all, elliottClear: false, elliottLineBtn: true }).elliottLineBtn).toBe(false);
  });
});
