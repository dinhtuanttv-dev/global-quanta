// T-254 (cờ taMultiTf): chọn khung, đổi chỗ, nối nến giữa hai khung, và trạng thái nhớ trên máy.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { MULTI_TF_KEY, linkedIndex, normalizeFrames, parseMultiTf, swapFrames, type Frame } from "./multiTfModel";
import { useMultiTf, type MultiTf } from "./useMultiTf";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("chọn khung", () => {
  it("mới mở: tuần + 4 giờ (1 giờ khi chưa có khung 4 giờ), không trùng chart chính", () => {
    expect(normalizeFrames([], "D", true)).toEqual(["W", "4H"]);
    expect(normalizeFrames([], "D", false)).toEqual(["W", "1H"]);
    expect(normalizeFrames([], "W", true)).toEqual(["4H", "D"]);
  });
  it("khung đã lưu mà không dùng được / trùng thì thay, các khung khác giữ nguyên", () => {
    expect(normalizeFrames(["4H", "M"], "D", false)).toEqual(["W", "M"]);
    expect(normalizeFrames(["D", "W"], "D", true)).toEqual(["4H", "W"]);
    expect(parseMultiTf('{"on":true,"frames":["W","W","xx","M","1H","5m"]}')).toEqual({ on: true, frames: ["W", "M", "1H"] });
    expect(parseMultiTf("hỏng")).toEqual({ on: false, frames: [] });
  });
  it("đưa chart phụ lên chính: hai bên đổi chỗ", () => {
    expect(swapFrames(["W", "4H"], "D", "W")).toEqual(["D", "4H"]);
    expect(swapFrames(["W", "4H"], "D", "15m")).toEqual(["W", "4H"]);
  });
});

describe("nối nến giữa hai khung", () => {
  const D: Frame = { tf: "D", dates: ["2026-12-18", "2026-12-21", "2026-12-22", "2026-12-24", "2026-12-25"] }, W: Frame = { tf: "W", dates: ["2026-12-14", "2026-12-21"] };
  const M: Frame = { tf: "M", dates: ["2026-11-02", "2026-12-01"] };
  const H4: Frame = { tf: "4H", dates: ["2026-12-22T09:00:00+07:00", "2026-12-22T13:00:00+07:00", "2026-12-24T09:00:00+07:00", "2026-12-24T13:00:00+07:00", "2026-12-25T09:00:00+07:00"] };
  const H1: Frame = { tf: "1H", dates: ["2026-12-24T09:00:00+07:00", "2026-12-24T13:00:00+07:00", "2026-12-24T14:00:00+07:00", "2026-12-25T09:00:00+07:00"] };
  it("sang khung lớn hơn: nến chứa nó", () => {
    expect(D.dates.map((_, i) => linkedIndex(D, i, W))).toEqual([0, 1, 1, 1, 1]);
    expect(linkedIndex(W, 1, M)).toBe(1);
    // Nến chiều 24/12 là của NGÀY 24, không nhảy sang 25.
    expect(H4.dates.map((_, i) => linkedIndex(H4, i, D))).toEqual([2, 2, 3, 3, 4]);
    expect(linkedIndex(H1, 2, H4)).toBe(3);
  });
  it("sang khung nhỏ hơn: nến cuối nằm trong nó (cùng giá đóng cửa)", () => {
    expect([2, 3, 4].map((i) => linkedIndex(D, i, H4))).toEqual([1, 3, 4]);
    expect([0, 1].map((i) => linkedIndex(W, i, D))).toEqual([0, 4]);
    expect([2, 3].map((i) => linkedIndex(H4, i, H1))).toEqual([0, 2]);
  });
  it("khung kia chưa có dữ liệu đoạn đó: −1, không chỉ sang nến khác", () => {
    expect(linkedIndex(D, 0, H4)).toBe(-1); expect(linkedIndex(D, 1, H4)).toBe(-1);
    expect(linkedIndex({ tf: "D", dates: ["2020-01-02"] }, 0, W)).toBe(-1);
    expect(linkedIndex(D, 9, W)).toBe(-1);
  });
});

describe("useMultiTf", () => {
  let root: ReturnType<typeof createRoot> | null = null, m: MultiTf;
  const Probe = ({ on, tf, h4 = true }: { on: boolean; tf: Timeframe; h4?: boolean }) => { m = useMultiTf(on, tf, h4); return null; };
  const render = (on: boolean, tf: Timeframe, h4?: boolean) => { root ??= createRoot(document.createElement("div")); act(() => root!.render(<Probe on={on} tf={tf} h4={h4} />)); };
  beforeEach(() => localStorage.clear());
  afterEach(() => { act(() => root?.unmount()); root = null; });

  it("cờ tắt: không khung nào, không xin dữ liệu, không ghi gì trên máy, kể cả khi lần trước đã bật", () => {
    localStorage.setItem(MULTI_TF_KEY, '{"on":true,"frames":["1H","4H"]}');
    const before = localStorage.getItem(MULTI_TF_KEY);
    render(false, "D"); render(false, "W");
    expect(m).toMatchObject({ on: false, frames: [], needMinutes: false, needHours: false });
    expect(localStorage.getItem(MULTI_TF_KEY)).toBe(before);
  });
  it("bật, đổi khung chính sang khung của chart phụ thì đổi chỗ rồi trả lại đúng", () => {
    render(true, "D"); expect(m.on).toBe(false);
    act(() => m.toggle());
    expect(m).toMatchObject({ on: true, frames: ["W", "4H"], needHours: true, needMinutes: false });
    render(true, "4H"); expect(m.frames).toEqual(["W", "D"]);
    render(true, "D"); expect(m.frames).toEqual(["W", "4H"]);
  });
  it("chọn khung chart phụ kia đang dùng: đổi chỗ hai chart phụ; thêm tối đa ba; đóng hết thì thoát và nhớ khung", () => {
    render(true, "D"); act(() => m.toggle());
    act(() => m.setFrame(0, "4H")); expect(m.frames).toEqual(["4H", "W"]);
    act(() => m.setFrame(0, "1H")); expect(m).toMatchObject({ frames: ["1H", "W"], needMinutes: true });
    act(() => m.add!()); expect(m.frames).toHaveLength(3); expect(m.add).toBeNull(); expect(new Set(m.frames).size).toBe(3);
    act(() => m.remove(2)); act(() => m.remove(0)); expect(m.frames).toEqual(["W"]);
    act(() => m.remove(0)); expect(m.on).toBe(false);
    act(() => m.toggle()); expect(m.frames).toEqual(["W"]);
  });
});
