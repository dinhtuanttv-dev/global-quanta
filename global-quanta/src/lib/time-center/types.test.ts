
import { describe, expect, it } from "vitest";
import {
  distribution,
  field,
  freezeTree,
  na,
  ok,
  partial,
  quantile,
} from "./types";

describe("Hợp đồng chất lượng và mẫu tham chiếu", () => {
  it("mọi trường có giá trị, chất lượng và lý do", () => {
    expect(ok(0, "Hợp lệ")).toEqual({
      value: 0, quality: "ok", reason: "Hợp lệ",
    });

    expect(partial(false, "Thiếu lịch")).toEqual({
      value: false, quality: "partial", reason: "Thiếu lịch",
    });

    expect(na("Thiếu mẫu")).toEqual({
      value: null, quality: "na", reason: "Thiếu mẫu",
    });

    expect(field(1, "Gốc", false, "Cảnh báo").quality).toBe("partial");
  });

  it.each([0, 1, 9])("n=%i chỉ hiện số quan sát", n => {
    const d = distribution(Array.from({ length: n }, (_, i) => i), 5);

    expect(d.n.value).toBe(n);
    expect(d.median.value).toBeNull();
    expect(d.min.value).toBeNull();
    expect(d.max.value).toBeNull();
    expect(d.p25.value).toBeNull();
    expect(d.p75.value).toBeNull();
    expect(d.percentile.value).toBeNull();
  });

  it.each([10, 19])("n=%i hiện trung vị và khoảng", n => {
    const d = distribution(Array.from({ length: n }, (_, i) => i + 1), 5);

    expect(d.median.value).toBe((n + 1) / 2);
    expect(d.min.value).toBe(1);
    expect(d.max.value).toBe(n);
    expect(d.p25.value).toBeNull();
    expect(d.p75.value).toBeNull();
    expect(d.percentile.value).toBeNull();
  });

  it("n=20 bắt đầu hiện phân vị và xử lý đồng hạng", () => {
    const d = distribution([
      ...Array<number>(8).fill(1),
      ...Array<number>(4).fill(2),
      ...Array<number>(8).fill(3),
    ], 2);

    expect(d.percentile.value).toBe(50);
    expect(d.p25.value).toBe(1);
    expect(d.p75.value).toBe(3);
  });

  it("không tính NaN và Infinity thành mẫu", () => {
    const d = distribution([...Array<number>(19).fill(1), NaN, Infinity], 1);

    expect(d.n.value).toBe(19);
    expect(d.percentile.value).toBeNull();
  });

  it("không sửa mảng đầu vào", () => {
    const input = [3, 1, 2];
    distribution(input, 2);
    expect(input).toEqual([3, 1, 2]);
  });

  it("nội suy phân vị và chặn đầu vào sai", () => {
    expect(quantile([1, 3, 5, 7], 0.5)).toBe(4);
    expect(() => quantile([], 0.5)).toThrow(RangeError);
  });

  it("đóng băng các đối tượng con", () => {
    const x = freezeTree({ a: [{ b: 1 }] });

    expect(Object.isFrozen(x)).toBe(true);
    expect(Object.isFrozen(x.a)).toBe(true);
    expect(Object.isFrozen(x.a[0])).toBe(true);
  });
});
