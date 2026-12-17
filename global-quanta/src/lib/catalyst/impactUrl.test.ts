import { describe, expect, it } from "vitest";
import { readImpactUrl, writeImpactUrl, EMPTY_SELECTION } from "./impactUrl";

describe("impactUrl (A2)", () => {
  it("đọc và kiểm hợp lệ, giá trị lạ bị bỏ", () => {
    expect(readImpactUrl("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=hpg&impactIcb=1750&impactQ=ngân hàng")).toEqual({ view: "impact", sel: { ticker: "HPG", icb: "1750", query: "ngân hàng" } });
    expect(readImpactUrl("?macroView=x&impactTicker=HPG!!&impactIcb=17")).toEqual({ view: null, sel: { ticker: null, icb: null, query: "" } });
  });
  it("ghi: giữ tham số khác, bỏ tham số rỗng, tab con khác không mang lựa chọn", () => {
    expect(writeImpactUrl("?tab=phan-tich-vi-mo&x=1", "impact", { ticker: "HPG", icb: null, query: "" })).toBe("?tab=phan-tich-vi-mo&x=1&macroView=impact&impactTicker=HPG");
    expect(writeImpactUrl("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=HPG", "radar", { ticker: "HPG", icb: "1750", query: "a" })).toBe("?tab=phan-tich-vi-mo&macroView=radar");
    expect(writeImpactUrl("?tab=phan-tich-vi-mo&macroView=impact", "macro", EMPTY_SELECTION)).toBe("?tab=phan-tich-vi-mo");
  });
  it("đọc lại đúng thứ đã ghi", () => {
    const sel = { ticker: "VCB", icb: "8300", query: "ngân" };
    expect(readImpactUrl(writeImpactUrl("?tab=phan-tich-vi-mo", "impact", sel))).toEqual({ view: "impact", sel });
  });
});
