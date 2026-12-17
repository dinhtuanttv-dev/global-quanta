// T41-1: khoá đường MẶC ĐỊNH của GlassSubtabs (dùng chung 5 tab: Elite10, Nhật ký, Thế giới, Ngành, Vĩ mô).
// HTML mốc chụp từ main 6c881b1f trước khi thêm revealActive. Đổi mặc định → test này lỗi (hàng rào docs/vi-mo-giao-dien/02_KE_HOACH_T041.md §5).
import { afterEach, describe, expect, it } from "vitest";
import { act, useState } from "react";
import { cleanup, render } from "../../../test/rtl-lite";
import { GlassSubtabs } from "./index";

afterEach(cleanup);
const items = [{ id: "a", label: "Một", icon: <i />, badge: 3, title: "t1", testId: "ta" }, { id: "b", label: "Hai" }, { id: "c", label: "Ba" }] as const;
const BASE_A = "<div role=\"tablist\" aria-label=\"Thử\" class=\"q-subtabs q-subtabs-scroll x\" data-testid=\"tl\"><button type=\"button\" role=\"tab\" id=\"g-a-tab\" aria-selected=\"false\" aria-controls=\"g-a-panel\" tabindex=\"-1\" title=\"t1\" class=\"q-subtab\" data-testid=\"ta\"><span class=\"q-subtab-icon\" aria-hidden=\"true\"><i></i></span><span>Một</span><span class=\"q-subtab-badge\">3</span></button><button type=\"button\" role=\"tab\" id=\"g-b-tab\" aria-selected=\"true\" aria-controls=\"g-b-panel\" tabindex=\"0\" class=\"q-subtab\"><span>Hai</span></button><button type=\"button\" role=\"tab\" id=\"g-c-tab\" aria-selected=\"false\" aria-controls=\"g-c-panel\" tabindex=\"-1\" class=\"q-subtab\"><span>Ba</span></button></div>";
const BASE_B = "<div class=\"q-subtabs-row\"><div role=\"tablist\" aria-label=\"Thử\" class=\"q-subtabs q-subtabs-scroll\"><button type=\"button\" role=\"tab\" id=\"h-a-tab\" aria-selected=\"true\" aria-controls=\"h-a-panel\" tabindex=\"0\" title=\"t1\" class=\"q-subtab\" data-testid=\"ta\"><span class=\"q-subtab-icon\" aria-hidden=\"true\"><i></i></span><span>Một</span><span class=\"q-subtab-badge\">3</span></button><button type=\"button\" role=\"tab\" id=\"h-b-tab\" aria-selected=\"false\" aria-controls=\"h-b-panel\" tabindex=\"-1\" class=\"q-subtab\"><span>Hai</span></button><button type=\"button\" role=\"tab\" id=\"h-c-tab\" aria-selected=\"false\" aria-controls=\"h-c-panel\" tabindex=\"-1\" class=\"q-subtab\"><span>Ba</span></button></div><span>R</span></div>";

describe("GlassSubtabs — đường mặc định không đổi (T41-1)", () => {
  it("không truyền revealActive: HTML y như main", () => {
    const a = render(<GlassSubtabs ariaLabel="Thử" idPrefix="g" value="b" onChange={() => {}} items={items} className="x" testId="tl" />);
    const b = render(<GlassSubtabs ariaLabel="Thử" idPrefix="h" value="a" onChange={() => {}} items={items} rightSlot={<span>R</span>} onHover={() => {}} />);
    expect(a.container.innerHTML).toBe(BASE_A);
    expect(b.container.innerHTML).toBe(BASE_B);
  });
  it("revealActive={false}: HTML y như main; đổi tab không chạm scrollLeft", () => {
    function T() { const [v, setV] = useState<"a" | "b" | "c">("b"); return <><GlassSubtabs ariaLabel="Thử" idPrefix="g" value={v} onChange={setV} items={items} className="x" testId="tl" revealActive={false} /><button data-testid="go" onClick={() => setV("c")} /></>; }
    const r = render(<T />);
    const list = r.container.querySelector('[role="tablist"]') as HTMLElement;
    expect(list.outerHTML).toBe(BASE_A);
    list.scrollLeft = 7;
    act(() => { (r.container.querySelector('[data-testid="go"]') as HTMLElement).click(); });
    expect(list.scrollLeft).toBe(7);
    expect(list.hasAttribute("data-more-right")).toBe(false);
  });
});

describe("GlassSubtabs revealActive (T41-1, chỉ tab Vĩ mô bật)", () => {
  // happy-dom không dàn trang: giả lập thanh rộng 100px, mỗi tab 80px nằm liền nhau.
  const layout = (list: HTMLElement) => {
    Object.defineProperty(list, "clientWidth", { configurable: true, get: () => 100 });
    Object.defineProperty(list, "scrollWidth", { configurable: true, get: () => 240 });
    list.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 30, height: 30, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    list.querySelectorAll<HTMLElement>('[role="tab"]').forEach((b, i) => {
      b.getBoundingClientRect = () => { const l = i * 80 - list.scrollLeft; return { left: l, right: l + 80, width: 80, top: 0, bottom: 30, height: 30, x: l, y: 0, toJSON: () => ({}) } as DOMRect; };
    });
  };
  function T({ start }: { start: "a" | "b" | "c" }) {
    const [v, setV] = useState(start);
    return <><GlassSubtabs ariaLabel="Thử" idPrefix="r" value={v} onChange={setV} items={items} testId="rl" revealActive /><button data-testid="to-c" onClick={() => setV("c")} /><button data-testid="to-a" onClick={() => setV("a")} /></>;
  }
  it("đổi sang tab bị che bên phải → cuộn để tab hiện trọn; về tab đầu → về 0; mép mờ theo vị trí", () => {
    const r = render(<T start="a" />);
    const list = r.container.querySelector('[data-testid="rl"]') as HTMLElement;
    layout(list);
    expect(list.className).toContain("q-subtabs-reveal");
    act(() => { (r.container.querySelector('[data-testid="to-c"]') as HTMLElement).click(); });
    // tab c nằm 160–240px → scrollLeft = 240 + 12 − 100 = 152
    expect(list.scrollLeft).toBe(152);
    expect(list.dataset.moreLeft).toBe("1");
    act(() => { (r.container.querySelector('[data-testid="to-a"]') as HTMLElement).click(); });
    expect(list.scrollLeft).toBe(0);
    expect(list.dataset.moreRight).toBe("1");
    expect(list.dataset.moreLeft).toBe("0");
  });
  it("ChatXucTacTab bật revealActive; 4 tab khác không bật", async () => {
    const { readFileSync } = await import("node:fs");
    const src = (f: string) => readFileSync(`${process.cwd()}/src/components/${f}`, "utf8");
    expect(src("MainTabs/ChatXucTac/ChatXucTacTab.tsx")).toMatch(/<GlassSubtabs[^>]*revealActive \/>/);
    for (const f of ["elite10/Elite10Hub.tsx", "elite10/journal/JournalTab.tsx", "MainTabs/KetNoiTheGioi/KetNoiTheGioiTab.tsx", "MainTabs/LocNganh/LocNganhTab.tsx"]) expect(src(f)).not.toMatch(/revealActive/);
  });
});
