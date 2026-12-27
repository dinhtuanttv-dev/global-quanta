import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import { GlassLayer } from "./GlassLayer";

afterEach(() => cleanup());
const key = (k: string, shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k, shiftKey });

function Demo() {
  const [a, setA] = useState(false), [b, setB] = useState(false);
  return (
    <div data-testid="shell" style={{ isolation: "isolate" }}>
      <button data-testid="open" onClick={() => setA(true)}>Mở</button>
      {a && <GlassLayer onClose={() => setA(false)}><div data-testid="A"><button data-testid="a1">1</button><button data-testid="a2" data-layer-focus onClick={() => setB(true)}>2</button><button tabIndex={-1}>bỏ qua</button></div></GlassLayer>}
      {b && <GlassLayer onClose={() => setB(false)}><div data-testid="B"><button data-testid="b1">b</button></div></GlassLayer>}
    </div>
  );
}

describe("GlassLayer (T-273)", () => {
  it("dựng ngoài vỏ kính, giữ lớp kính; Tab quay vòng; đóng thì trả tiêu điểm", () => {
    render(<Demo />); screen.getByTestId("open").focus(); fireEvent.click(screen.getByTestId("open"));
    const a = screen.getByTestId("A");
    expect(screen.getByTestId("shell").contains(a)).toBe(false); expect(a.closest(".q-ui .q-glass")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("a2"));
    key("Tab"); expect(document.activeElement).toBe(screen.getByTestId("a1"));
    key("Tab", true); expect(document.activeElement).toBe(screen.getByTestId("a2"));
    key("Escape"); expect(screen.queryByTestId("A")).toBeNull(); expect(document.activeElement).toBe(screen.getByTestId("open"));
  });
  it("hai lớp chồng nhau: Esc chỉ đóng lớp trên cùng", () => {
    render(<Demo />); fireEvent.click(screen.getByTestId("open")); fireEvent.click(screen.getByTestId("a2"));
    expect(screen.getByTestId("B")).toBeTruthy();
    key("Escape"); expect(screen.queryByTestId("B")).toBeNull(); expect(screen.getByTestId("A")).toBeTruthy(); expect(document.activeElement).toBe(screen.getByTestId("a2"));
    key("Escape"); expect(screen.queryByTestId("A")).toBeNull();
  });
});
