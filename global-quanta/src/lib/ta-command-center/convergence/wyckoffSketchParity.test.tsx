// SN5-D: tách hình học WyckoffSketch ra wyckoffGeometry (và mô hình ra convergenceModel) KHÔNG được đổi một ký tự SVG nào của bảng Hợp lưu.
// Ảnh chụp tạo trên WyckoffSketch TRƯỚC khi tách (origin/main 5df952c6), giữ nguyên sau khi tách.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import WyckoffSketch from "../../../components/MainTabs/TaVnIndex/WyckoffSketch";
import { convergenceModel } from "./convergenceModel";
import { BENCH, CONV_CASES } from "./convergenceTestData";

describe("WyckoffSketch — SVG không đổi sau khi tách wyckoffGeometry", () => {
  for (const [t, c] of Object.entries(CONV_CASES)) {
    it(t, () => {
      const m = convergenceModel(c.bars, BENCH, c.buy)!;
      expect(renderToStaticMarkup(<WyckoffSketch bars={m.window} w={m.w} conv={m.conv} obs={m.obs} fvgs={m.fvgs} ticker={t} />)).toMatchSnapshot();
    });
  }
});
