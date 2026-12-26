// T-257: chữ trên trục giá của lớp vẽ theo đúng thang % / chỉ số hoá.
import { describe, expect, it } from "vitest";
import { DrawLayer } from "../draw2/DrawLayer";

const at = (mode: number) => {
  const layer = new DrawLayer();
  layer.attached({
    chart: { timeScale: () => ({ getVisibleLogicalRange: () => ({ from: 2.4, to: 10 }) }) },
    series: { priceScale: () => ({ options: () => ({ mode }) }), dataByIndex: (i: number) => (i === 3 ? { close: 200 } : null), priceToCoordinate: () => 50 },
    requestUpdate: () => {},
  } as never);
  layer.setDrawing({ items: [], axis: [{ price: 220, color: "#fff", text: "220" }] });
  return layer.priceAxisViews()[0].text();
};

describe("T-257: nhãn trục của hình vẽ", () => {
  it("thang %: phần trăm so với đóng cửa nến đầu khung nhìn", () => expect(at(2)).toBe("+10,00%"));
  it("chỉ số 100", () => expect(at(3)).toBe("110,00"));
  it("thang giá và thang log giữ chữ giá", () => expect([at(0), at(1)]).toEqual(["220", "220"]));
});
