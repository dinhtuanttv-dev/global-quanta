// T-255/253/254: công tắc xem thử chỉ có tác dụng trên bản xem thử của Vercel; bản chính luôn theo Gateway.
import { describe, expect, it } from "vitest";
import { FEATURES_DEFAULT, parseMarketFeatures, withPreview } from "./useMarketFeatures";

describe("withPreview", () => {
  it("bản chính: địa chỉ có ?thu=chart cũng không đổi gì (trả về đúng đối tượng cũ)", () => {
    for (const build of [undefined, "", "0"]) expect(withPreview(FEATURES_DEFAULT, build, "?thu=chart")).toBe(FEATURES_DEFAULT);
  });
  it("bản xem thử: chỉ khi địa chỉ có ?thu=chart, và chỉ các cờ chart này", () => {
    expect(withPreview(FEATURES_DEFAULT, "1", "")).toBe(FEATURES_DEFAULT);
    const on = withPreview(FEATURES_DEFAULT, "1", "?tab=ta&thu=chart");
    expect(Object.entries(on).filter(([k, v]) => v !== FEATURES_DEFAULT[k as keyof typeof FEATURES_DEFAULT]).map(([k]) => k).sort()).toEqual(["ta4h", "taMultiTf", "taSeason", "taTimeContext", "taTimeEvents", "taTimeOnchart", "taTimePlan", "taTimeRefine", "taTimeSeason", "taTimeSources", "taTimeZone", "timeCoreFix", "timeSeasonCheck"]);
  });
  it("Gateway thiếu / sai kiểu -> tắt; true -> bật", () => {
    expect(parseMarketFeatures({ ta4h: "true", taSeason: 1, timeSeasonCheck: "1" })).toMatchObject({ timeSeasonCheck: false, ta4h: false, taSeason: false, taMultiTf: false });
    expect(parseMarketFeatures({ ta4h: true, taSeason: true, taMultiTf: true, timeSeasonCheck: true })).toMatchObject({ ta4h: true, taSeason: true, taMultiTf: true, timeSeasonCheck: true });
  });
});
