// Kiểm production 26/12/2026 (T-239): nhãn né cả chú giải OHLC; vẫn đo khi không có bảng kết quả; chip đổi chữ thì đo lại.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import BaseMapCover, { measureCover } from "./BaseMapCover";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const box = (el: Element, top: number) => { el.getBoundingClientRect = () => ({ left: 8, top, right: 208, bottom: top + 14, width: 200, height: 14 }) as DOMRect; };
function stage(extra = "") {
  const host = document.createElement("div");
  host.innerHTML = `<div class="ws-legend"><b id="t">FPT</b><span class="ws-legend-extras"><span><i id="ma">MA</i></span></span></div><div class="ws-chips"><div id="chip">Ngày: GĐ 4</div></div>${extra}`;
  host.querySelectorAll("#t, #ma, #chip, .bm-earn").forEach((e, i) => box(e, 10 + i * 20));
  return host;
}

describe("vùng che trên chart", () => {
  it("không có bảng kết quả: vẫn có chú giải (không đặc) và chip (đặc)", () => {
    expect(measureCover(stage()).map((r) => [r.top, r.solid])).toEqual([[10, false], [30, false], [50, true]]);
  });
  it("có bảng kết quả: bảng là vùng đặc", () => {
    expect(measureCover(stage('<section class="bm-earn"></section>')).filter((r) => r.solid)).toHaveLength(2);
  });
  it("chip đổi chữ trong cùng hàng thì đo lại; gỡ lớp thì trả vùng rỗng", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const host = stage(), mount = document.createElement("div"), onCover = vi.fn();
    host.appendChild(mount); document.body.appendChild(host);
    const root = createRoot(mount);
    // BaseMapCover đo khung cha trực tiếp của nó: gắn vào một div con rồi đưa mốc ra khung chart như khi render thật.
    Object.defineProperty(mount, "appendChild", { value: (n: Node) => host.appendChild(n) });
    Object.defineProperty(mount, "removeChild", { value: (n: Node) => host.removeChild(n) });
    await act(async () => { root.render(<BaseMapCover onCover={onCover} />); });
    const before = onCover.mock.calls.length;
    await act(async () => { host.querySelector("#chip")!.textContent = "Ngày: GĐ 2"; await new Promise((r) => setTimeout(r, 60)); });
    expect(onCover.mock.calls.length).toBeGreaterThan(before);
    await act(async () => root.unmount());
    expect(onCover.mock.calls[onCover.mock.calls.length - 1]).toEqual([[]]);
    host.remove(); vi.unstubAllGlobals();
  });
});
