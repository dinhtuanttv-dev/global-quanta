// @vitest-environment node
// T-231 (FEATURE_PSV2_EW): 2 chuông Elliott của Smart Note — "E hoàn tất" (giá vượt lại điểm cuối D) và "Cú đẩy chạm mục tiêu".
import { describe, expect, it } from "vitest";
import { waveMilestonesOf } from "./milestones";
import { insightOf } from "./patternInsights";
import { day, flatBars, pattern } from "./fixtures";
import { alertOverlayItems, PIN_COLOR } from "../chart/alertOverlayScene";

const NAMES = ["Đỉnh 1", "Đáy 1", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"];
const pts = (prices: number[]) => prices.map((price, k) => ({ name: NAMES[k], i: k * 6, date: day(k * 6), price }));
// Giá đóng cửa nến cuối nằm GIỮA điểm E và mức D (chưa qua mức nào).
const ins = (prices: number[], over = {}, close = 88) => insightOf(pattern({ points: pts(prices), ...over }), { bars: { daily: flatBars(40, (i) => (i === 39 ? { c: close } : {})), weekly: [] } });

describe("chuông Elliott (waveMilestonesOf)", () => {
  it("tam giác thu hẹp tăng đủ E: E hoàn tất = vượt lên điểm D, cú đẩy = mục tiêu ≈ chân rộng nhất", () => {
    const m = waveMilestonesOf(ins([100, 80, 95, 84, 91, 87]));
    expect(m.map((x) => [x.role, x.label, x.kind, x.price, x.disabled])).toEqual([
      ["ewDone", "E hoàn tất", "above", 91, null],
      ["ewTarget", "Cú đẩy chạm mục tiêu", "above", 107, null],
    ]);
  });
  it("tam giác giảm (thị trường giảm): E hoàn tất = thủng xuống điểm D, mục tiêu phía dưới", () => {
    const m = waveMilestonesOf(ins([80, 100, 85, 96, 89, 93], { dir: "bear" }, 92));
    expect(m.map((x) => [x.role, x.kind, x.price])).toEqual([["ewDone", "below", 89], ["ewTarget", "below", 73]]);
  });
  it("mới có A–D (chờ E): hai chuông bị khoá có lý do", () => {
    const m = waveMilestonesOf(ins([100, 80, 95, 84, 91]));
    expect(m.map((x) => [x.role, x.disabled])).toEqual([["ewDone", "chờ sóng E hình thành"], ["ewTarget", "chờ sóng E hình thành"]]);
  });
  it("giá đóng cửa gần nhất đã qua mức -> khoá, ghi lý do (chuông không còn báo trước)", () => {
    const past = insightOf(pattern({ points: pts([100, 80, 95, 84, 91, 87]) }), { bars: { daily: flatBars(40, (i) => (i === 39 ? { c: 92 } : {})), weekly: [] } });
    const m = waveMilestonesOf(past);
    expect(m[0].disabled).toMatch(/đã qua mức 91 — sóng cuối đã hoàn tất/);
    expect(m[1].disabled).toBeNull();
  });
  it("mẫu không khớp luật Elliott: không có chuông Elliott", () => {
    expect(waveMilestonesOf(ins([100, 80, 95, 70, 91, 87]))).toEqual([]);
  });
});

describe("chuông Elliott trên chart", () => {
  it("chuông ewDone / ewTarget tô tím, chuông cũ giữ màu cũ", () => {
    const items = alertOverlayItems({ topFit: null, confluence: [], alerts: [
      { id: "a", date: day(39), price: 91, label: "E hoàn tất", role: "ewDone", triggered: false },
      { id: "b", date: day(39), price: 120, label: "Mục tiêu 1×", role: "target1", triggered: false },
    ] });
    const colorAt = (p: number) => { const x = items.find((y) => y.kind === "alertLine" && y.price === p); return x && x.kind === "alertLine" ? x.color : undefined; };
    expect(colorAt(91)).toBe(PIN_COLOR.wave);
    expect(colorAt(120)).toBe(PIN_COLOR.alert);
  });
});
