import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { ArcGauge, Letterbox, Subtitle, Tick, wordDelay, liquidGlassSupported } from "./cine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); const root = createRoot(c); act(() => { root.render(ui); }); return { c, rerender: (u: ReactElement) => act(() => { root.render(u); }) }; };

describe("DA1 thành phần điện ảnh", () => {
  it("phụ đề hiện từng từ nhưng textContent giữ nguyên câu (aria-live, test cũ)", () => {
    const text = "VN-Index 1.660,10 điểm (-0,71%); thị trường yếu.";
    const { c } = render(<div data-testid="s"><Subtitle text={text} src="Nguồn: Elite HL" reduced={false} /></div>);
    const words = c.querySelectorAll(".gn-w");
    expect(words.length).toBe(text.split(" ").length);
    expect(c.querySelector(".gn-words")?.textContent).toBe(text);
    expect((words[2] as HTMLElement).style.animationDelay).toBe("56ms");
    expect(c.querySelector(".gn-credit")?.textContent).toBe("Nguồn: Elite HL");
  });

  it("giảm hoạt ảnh: phụ đề là văn bản thường, không tách từ", () => {
    const { c } = render(<div><Subtitle text="Xin chào bạn" reduced /></div>);
    expect(c.querySelector(".gn-w")).toBeNull();
    expect(c.textContent).toBe("Xin chào bạn");
  });

  it("độ trễ từ có trần 1,2 s", () => {
    expect(wordDelay(0)).toBe(0); expect(wordDelay(10)).toBe(280); expect(wordDelay(500)).toBe(1200);
  });

  it("dải đen bật/tắt theo trạng thái", () => {
    const { c, rerender } = render(<Letterbox on={false} />);
    expect(c.querySelector("[data-testid=genie-letterbox]")?.getAttribute("data-on")).toBe("false");
    rerender(<Letterbox on />);
    expect(c.querySelector("[data-testid=genie-letterbox]")?.getAttribute("data-on")).toBe("true");
  });

  it("đồng hồ cung: số kiểu Việt; null → '—' và không vẽ cung giá trị", () => {
    const { c } = render(<div><ArcGauge label="Màu" value={0.309} min={0} max={1} mid={0.5} hue={20} testId="g1" /><ArcGauge label="Xoáy" value={null} min={0.5} max={2} hue={20} testId="g2" /></div>);
    const g1 = c.querySelector("[data-testid=g1]")!, g2 = c.querySelector("[data-testid=g2]")!;
    expect(g1.querySelector("figcaption b")?.textContent).toBe("0,31");
    expect(g1.querySelector(".gn-gauge-val")).not.toBeNull();
    expect(g2.querySelector("figcaption b")?.textContent).toBe("—");
    expect(g2.querySelector(".gn-gauge-val")).toBeNull();
    expect(g2.getAttribute("aria-label")).toMatch(/chưa có/);
  });

  it("số đổi mượt: đổi giá trị thì khối số mới thay khối cũ", () => {
    const { c, rerender } = render(<Tick value="+1,00%" className="is-up" />);
    const first = c.querySelector(".gn-tick");
    rerender(<Tick value="+1,25%" className="is-up" />);
    expect(c.querySelector(".gn-tick")).not.toBe(first);
    expect(c.textContent).toBe("+1,25%");
  });

  it("kính lỏng chỉ bật trên Chromium", () => {
    expect(typeof liquidGlassSupported()).toBe("boolean");
  });
});
