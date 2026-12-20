import { describe, expect, it } from "vitest";

import {
  FEATURES_DEFAULT,
  parseMarketFeatures,
} from "../../src/hooks/useMarketFeatures";

describe("T-092 · Công tắc mô phỏng cấu trúc MTF", () => {
  it("mặc định tắt và giữ nguyên Gateway cũ", () => {
    expect(FEATURES_DEFAULT.mtf3Space3d).toBe(false);
    expect(parseMarketFeatures({})).toEqual(FEATURES_DEFAULT);

    expect(parseMarketFeatures({
      timeCenter: true,
      timeCenterV2: true,
      brainSchema: true,
    }).mtf3Space3d).toBe(false);
  });

  it.each([
    [false, false, false],
    [false, true, false],
    [true, false, false],
    [true, true, true],
  ])(
    "độc lập với timeCenter=%s, timeCenterV2=%s",
    (timeCenter, timeCenterV2, expectedV2) => {
      const flags = parseMarketFeatures({
        mtf3Space3d: true,
        timeCenter,
        timeCenterV2,
      });

      expect(flags.mtf3Space3d).toBe(true);
      expect(flags.timeCenter).toBe(timeCenter);
      expect(flags.timeCenterV2).toBe(expectedV2);
    },
  );

  it.each([
    "1",
    "true",
    "on",
    1,
    0,
    false,
    null,
    undefined,
    {},
    [],
  ])("chỉ nhận boolean true, loại %j", value => {
    expect(parseMarketFeatures({
      mtf3Space3d: value,
    }).mtf3Space3d).toBe(false);
  });

  it("phản hồi lỗi giữ mặc định", () => {
    expect(parseMarketFeatures(null)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures(undefined)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures("invalid")).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures(1)).toEqual(FEATURES_DEFAULT);
  });

  it("không thay đổi các điều kiện phụ thuộc hiện hữu", () => {
    const flags = parseMarketFeatures({
      mtf3Space3d: true,
      genieVoice: true,
      taFlowState: true,
      flowBand: true,
      flowPressure: true,
      pringInsightV2: true,
      timeCenterV2: true,
      brainSchema: true,
    });

    expect(flags).toMatchObject({
      mtf3Space3d: true,
      brainSchema: true,
      genieVoice: false,
      taFlowState: false,
      flowBand: false,
      flowPressure: false,
      pringInsightV2: false,
      timeCenterV2: false,
    });
  });
});
