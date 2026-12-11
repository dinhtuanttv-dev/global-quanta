// DA5 — khói chữ số: chỉ dữ liệu thật, xếp chữ theo hàng trong thân.
import { describe, expect, it } from "vitest";
import { digitText, glyphSet, layoutGlyphs } from "./digits";
import { bodyCloud } from "../stage/scene";

const w = (symbol: string, close: number | null) => ({ symbol, close }) as never;

describe("khói chữ số", () => {
  it("chuỗi từ giá đóng cửa điều ước + tiền mặt, định dạng vi-VN", () => {
    expect(digitText({ wishes: [w("VPL", 103100), w("NAF", 52100)], cash: 0.0482 })).toBe("VPL 103.100 · NAF 52.100 · TIỀN MẶT 4,8% · ");
  });
  it("bỏ giá thiếu / không hợp lệ; không dữ liệu -> rỗng (tắt chữ)", () => {
    expect(digitText({ wishes: [w("ABC", null), w("XYZ", 0)], cash: null })).toBe("");
    expect(digitText(null)).toBe("");
    expect(digitText({ wishes: [], cash: 1.7 })).toBe(""); // tiền mặt ngoài 0..1 không hiển thị
  });
  it("bộ ký tự duy nhất, không có khoảng trắng", () => {
    expect(glyphSet("VPL 103.100")).toEqual(["V", "P", "L", "1", "0", "3", "."]);
  });
  it("mỗi ô chữ đúng một hạt, đọc theo hàng, ký tự lấy đúng thứ tự chuỗi", () => {
    const cloud = bodyCloud(3000), text = "VPL 103.100 · ", set = glyphSet(text);
    const slots = layoutGlyphs(cloud, text);
    expect(slots.length).toBeGreaterThan(60);
    expect(new Set(slots.map((s) => s.index)).size).toBe(slots.length);
    for (const s of slots) { expect(s.glyph).toBeGreaterThanOrEqual(0); expect(s.glyph).toBeLessThan(set.length); }
    // Hàng trên trước hàng dưới.
    for (let i = 1; i < slots.length; i++) expect(slots[i].cell[1]).toBeGreaterThanOrEqual(slots[i - 1].cell[1] - 1e-9);
    // Ký tự đầu tiên là "V".
    expect(set[slots[0].glyph]).toBe("V");
  });
  it("chuỗi rỗng -> không hạt chữ", () => { expect(layoutGlyphs(bodyCloud(500), "")).toEqual([]); });
});
