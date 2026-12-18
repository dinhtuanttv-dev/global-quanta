// PR-1 tinh chỉnh bảng giá (18/12): 4 nút Gọn/Thoáng · 3/1 bước · Độ sâu · Tập trung gom vào nút "Hiển thị".
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import BoardDisplayMenu, { isDefaultView } from "./BoardDisplayMenu";
import { DEFAULT_VIEW, type ViewPrefs } from "./scannerView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { roots.splice(0).forEach((r) => act(() => r.unmount())); document.body.innerHTML = ""; });

function mount(init: Partial<ViewPrefs> = {}, { board = true, narrow = false } = {}) {
  const log: Partial<ViewPrefs>[] = [];
  function Host() {
    const [v, setV] = useState<ViewPrefs>({ ...DEFAULT_VIEW, ...init });
    return <BoardDisplayMenu view={v} setView={(p) => { log.push(p); setV((c) => ({ ...c, ...p })); }} board={board} narrow={narrow} />;
  }
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  act(() => root.render(<Host />));
  const q = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const click = (e: Element | null) => act(() => { (e as HTMLElement).click(); });
  const btnByText = (t: string) => [...el.querySelectorAll<HTMLButtonElement>(".disp-pop button")].find((b) => b.textContent === t)!;
  return { el, q, click, btnByText, log };
}

describe("Nút Hiển thị", () => {
  it("đóng: chỉ 1 nút, không aria-controls, không chấm; mở: đủ 4 mục + Đặt lại (khoá khi đang mặc định)", () => {
    const m = mount();
    const b = m.q("board-display")!;
    expect(b.getAttribute("aria-controls")).toBeNull();
    expect(m.q("board-display-dot")).toBeNull();
    expect(m.q("board-display-pop")).toBeNull();
    m.click(b);
    expect(document.getElementById(b.getAttribute("aria-controls")!)).toBe(m.q("board-display-pop"));
    expect([...m.el.querySelectorAll(".disp-label")].map((e) => e.firstChild?.textContent)).toEqual(["Mật độ dòng", "Bước giá", "Độ sâu KL", "Tập trung"]);
    expect((m.q("board-display-reset") as HTMLButtonElement).disabled).toBe(true);
  });
  it("mỗi mục gọi đúng một bản vá cài đặt như 4 nút cũ", () => {
    const m = mount();
    m.click(m.q("board-display"));
    m.click(m.btnByText("Thoáng")); m.click(m.btnByText("1 bước"));
    m.click(m.q("board-depth")); m.click(m.q("scan-focus"));
    expect(m.log).toEqual([{ density: "comfortable" }, { levels: 1 }, { depth: true }, { focus: true }]);
    expect(m.q("board-depth")!.getAttribute("aria-checked")).toBe("true");
    expect(m.btnByText("1 bước").getAttribute("aria-pressed")).toBe("true");
  });
  it("khác mặc định → có chấm + nhãn đọc màn hình; Đặt lại về DEFAULT_VIEW", () => {
    const m = mount({ depth: true });
    expect(m.q("board-display-dot")).not.toBeNull();
    expect(m.q("board-display")!.getAttribute("aria-label")).toBe("Hiển thị (đang có tuỳ chỉnh)");
    m.click(m.q("board-display")); m.click(m.q("board-display-reset"));
    expect(m.log[m.log.length - 1]).toEqual(DEFAULT_VIEW);
    expect(m.q("board-display-dot")).toBeNull();
  });
  it("Siêu Quét: bước giá + độ sâu khoá kèm lý do; Tập trung vẫn dùng được", () => {
    const m = mount({}, { board: false });
    m.click(m.q("board-display"));
    expect(m.btnByText("3 bước").disabled).toBe(true);
    expect((m.q("board-depth") as HTMLButtonElement).disabled).toBe(true);
    expect(m.el.textContent).toContain("chỉ cho Bảng giá");
    expect((m.q("scan-focus") as HTMLButtonElement).disabled).toBe(false);
  });
  it("màn hình hẹp: mật độ / bước / độ sâu khoá (như cũ: ẩn), Tập trung dùng được", () => {
    const m = mount({}, { narrow: true });
    m.click(m.q("board-display"));
    expect(m.btnByText("Gọn").disabled).toBe(true);
    expect((m.q("scan-focus") as HTMLButtonElement).disabled).toBe(false);
  });
  it("Esc đóng và trả tiêu điểm về nút; bấm ra ngoài đóng", () => {
    const m = mount();
    m.click(m.q("board-display"));
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(m.q("board-display-pop")).toBeNull();
    expect(document.activeElement).toBe(m.q("board-display"));
    m.click(m.q("board-display"));
    act(() => { document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); });
    expect(m.q("board-display-pop")).toBeNull();
  });
  it("isDefaultView", () => {
    expect(isDefaultView(DEFAULT_VIEW)).toBe(true);
    expect(isDefaultView({ ...DEFAULT_VIEW, levels: 1 })).toBe(false);
  });
  it("SieuQuetAiTab không còn 4 nút rời (Gọn/Thoáng, 3/1 bước, Độ sâu, Tập trung) trên thanh lệnh", () => {
    const src = readFileSync(join(process.cwd(), "src/components/MainTabs/SieuQuetAI/SieuQuetAiTab.tsx"), "utf8");
    expect(src).toContain("<BoardDisplayMenu");
    expect(src).not.toMatch(/>Gọn<|>Thoáng<|>3 bước<|>1 bước<|>Độ sâu<|"Thoát tập trung"|data-testid="scan-focus"/);
  });
});
