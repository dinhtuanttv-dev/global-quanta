
import { describe, expect, it } from "vitest";

import {
  FEATURES_DEFAULT,
  parseMarketFeatures,
} from "../../src/hooks/useMarketFeatures";

describe("T-077 · Công tắc Thời gian v2", () => {
  it("mặc định giữ cả hai cờ tắt", () => {
    expect(FEATURES_DEFAULT.timeCenter).toBe(false);
    expect(FEATURES_DEFAULT.timeCenterV2).toBe(false);
    expect(parseMarketFeatures({})).toEqual(FEATURES_DEFAULT);
  });

  it.each([
    [false, false, false],
    [false, true, false],
    [true, false, false],
    [true, true, true],
  ])(
    "timeCenter=%s, timeCenterV2=%s → v2=%s",
    (timeCenter, timeCenterV2, expected) => {
      const result = parseMarketFeatures({ timeCenter, timeCenterV2 });

      expect(result.timeCenter).toBe(timeCenter);
      expect(result.timeCenterV2).toBe(expected);
    },
  );

  it("Gateway cũ chỉ trả cờ v1", () => {
    expect(parseMarketFeatures({ timeCenter: true })).toMatchObject({
      timeCenter: true,
      timeCenterV2: false,
    });
  });

  it.each(["1", "true", 1, null, undefined, {}, []])(
    "không chấp nhận giá trị v2 sai kiểu %j",
    value => {
      expect(parseMarketFeatures({
        timeCenter: true,
        timeCenterV2: value,
      }).timeCenterV2).toBe(false);
    },
  );

  it("phản hồi lỗi giữ mặc định", () => {
    expect(parseMarketFeatures(null)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures("invalid")).toEqual(FEATURES_DEFAULT);
  });

  it("giữ điều kiện phụ thuộc của các tính năng khác", () => {
    const result = parseMarketFeatures({
      genieVoice: true,
      flowBand: true,
      flowPressure: true,
      taFlowState: true,
      pringInsightV2: true,
    });

    expect(result.genieVoice).toBe(false);
    expect(result.flowBand).toBe(false);
    expect(result.flowPressure).toBe(false);
    expect(result.taFlowState).toBe(false);
    expect(result.pringInsightV2).toBe(false);
  });
});
