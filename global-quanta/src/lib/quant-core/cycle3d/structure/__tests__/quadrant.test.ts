import { describe, expect, it } from "vitest";
import { confirmQuadrants, rawQuadrant } from "../quadrant";
import { DEFAULT_PARAMS } from "../params";

describe("cycle3d · góc phần tư", () => {
  it("bốn góc theo chiều kim đồng hồ như RRG", () => {
    expect(rawQuadrant(-0.5, 0.5)).toBe(1);
    expect(rawQuadrant(0.5, 0.5)).toBe(2);
    expect(rawQuadrant(0.5, -0.5)).toBe(3);
    expect(rawQuadrant(-0.5, -0.5)).toBe(4);
    expect(rawQuadrant(NaN, 0.2)).toBe(0);
  });
  it("đổi góc cần 2 tuần liền; vùng trung tính giữ góc cũ", () => {
    const ys = [0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.1, 0.05];
    const zs = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.1, -0.05];
    const { confirmed } = confirmQuadrants(ys, zs, DEFAULT_PARAMS);
    expect(confirmed).toEqual([2, 2, 2, 2, 2, 1, 1, 1]);
  });
});
