import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { useOverflowFlag } from "./useOverflowFlag";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom không đo bố cục: cho scrollHeight đọc từ data-sh để giả nội dung dài/ngắn; clientHeight cố định 100.
function sized(el: HTMLElement) {
  Object.defineProperty(el, "clientHeight", { configurable: true, get: () => 100 });
  Object.defineProperty(el, "scrollHeight", { configurable: true, get: () => Number(el.dataset.sh ?? 0) });
}
const roCallbacks: Array<() => void> = [];
class FakeRO {
  cb: () => void;
  observed = new Set<Element>();
  constructor(cb: () => void) { this.cb = cb; roCallbacks.push(() => cb()); }
  observe(e: Element) { this.observed.add(e); }
  disconnect() { this.observed.clear(); }
}

function Box({ sh }: { sh: number }) {
  const ref = useOverflowFlag<HTMLDivElement>();
  const [long, setLong] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setLong((v) => !v)}>đổi</button>
      <div data-testid="body" data-sh={long ? 999 : sh} ref={(el) => { if (el) sized(el); ref(el); }}>
        {long ? <p>dài</p> : <span>ngắn</span>}
      </div>
    </div>
  );
}

let host: HTMLDivElement, root: Root;
beforeEach(() => {
  roCallbacks.length = 0;
  vi.stubGlobal("ResizeObserver", FakeRO);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("T-236 PR E: useOverflowFlag (U8 chỉ chặn cuộn lan khi nội dung thật sự dài)", () => {
  it("nội dung dài hơn khung → có data-overflow; ngắn → không", () => {
    act(() => root.render(<Box sh={300} />));
    expect(host.querySelector('[data-testid="body"]')!.hasAttribute("data-overflow")).toBe(true);
    act(() => root.render(<Box sh={100} />));
    // đổi data-sh không đổi cỡ thật trong jsdom → giả ResizeObserver báo
    act(() => roCallbacks.forEach((f) => f()));
    expect(host.querySelector('[data-testid="body"]')!.hasAttribute("data-overflow")).toBe(false);
  });
  it("đổi nội dung (như đổi tab) → đo lại qua MutationObserver", async () => {
    act(() => root.render(<Box sh={50} />));
    const body = host.querySelector('[data-testid="body"]')!;
    expect(body.hasAttribute("data-overflow")).toBe(false);
    await act(async () => { host.querySelector("button")!.click(); await Promise.resolve(); });
    expect(body.hasAttribute("data-overflow")).toBe(true);
  });
});

describe("T-236 PR E: CSS dùng chung tab Kỹ thuật", () => {
  const glass = fs.readFileSync(path.join(__dirname, "../../../../styles/ta-glass.css"), "utf8").replace(/\r\n/g, "\n");
  const ws = fs.readFileSync(path.join(__dirname, "workspace.css"), "utf8").replace(/\r\n/g, "\n");
  it("U8: overscroll-behavior: contain chỉ khi [data-overflow], trong .ta-glass", () => {
    expect(glass).toMatch(/\.ta-glass \.ws-inspector-body\[data-overflow\] \{ overscroll-behavior: contain; \}/);
    expect(glass.match(/overscroll-behavior/g)?.length).toBe(1);
  });
  it("U7: đệm cuối cho đèn Thần đèn chỉ khi thu cột Elite và không phải bố cục xếp chồng", () => {
    const m = glass.match(/@media \(min-width: 769px\) \{\n\s*\.app\[data-insight-collapsed\] \.ta-glass \.ws-inspector-body \{([^}]*)\}/);
    expect(m?.[1]).toContain("padding-bottom: 84px");
    expect(m?.[1]).toContain("scroll-padding-bottom: 84px");
  });
  it("N1: hộp thoại mở là flex cột, thân co giãn (không trừ số cố định 44px); hộp đóng không bị ép hiện", () => {
    expect(ws).toContain(".ws-dialog[open] { display: flex; flex-direction: column; }");
    expect(ws).toContain(".ws-dialog[open] > .ws-dialog-body { flex: 1 1 auto; min-height: 0; max-height: none; }");
    expect(ws).not.toMatch(/(^|\n)\.ws-dialog \{[^}]*display:/);
  });
});
