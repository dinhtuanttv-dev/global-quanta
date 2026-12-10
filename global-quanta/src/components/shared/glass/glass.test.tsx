import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { act } from "react";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import { EvidenceBadge, GlassAlert, GlassCard, GlassKpiStrip, GlassSubtabs, GlassTabShell } from "./index";

afterEach(cleanup);

function Tabs() {
  const [v, setV] = useState<"a" | "b" | "c">("a");
  return (
    <GlassSubtabs
      ariaLabel="Thử"
      idPrefix="t"
      value={v}
      onChange={setV}
      items={[
        { id: "a", label: "Một", icon: <svg data-testid="ic-a" />, testId: "tab-a" },
        { id: "b", label: "Hai", testId: "tab-b", badge: 3 },
        { id: "c", label: "Ba", testId: "tab-c" },
      ]}
    />
  );
}

const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); });

describe("bộ kính dùng chung", () => {
  it("GlassTabShell gắn q-glass + tw-scope", () => {
    render(<GlassTabShell testId="sh"><p>x</p></GlassTabShell>);
    const el = screen.getByTestId("sh");
    expect(el.className).toContain("q-glass");
    expect(el.className).toContain("tw-scope");
    expect(el.className).toContain("q-tab-shell-pad");
  });

  it("GlassSubtabs: biểu tượng thay số, aria, bấm và phím mũi tên", () => {
    render(<Tabs />);
    const a = screen.getByTestId("tab-a");
    expect(a.getAttribute("role")).toBe("tab");
    expect(a.getAttribute("aria-selected")).toBe("true");
    expect(a.getAttribute("aria-controls")).toBe("t-a-panel");
    expect(a.textContent).toBe("Một");
    expect(screen.getByTestId("ic-a")).toBeTruthy();
    expect(screen.getByTestId("tab-b").textContent).toBe("Hai3");
    fireEvent.click(screen.getByTestId("tab-b"));
    expect(screen.getByTestId("tab-b").getAttribute("aria-selected")).toBe("true");
    key(screen.getByTestId("tab-b"), "ArrowRight");
    expect(screen.getByTestId("tab-c").getAttribute("aria-selected")).toBe("true");
    key(screen.getByTestId("tab-c"), "ArrowRight");
    expect(screen.getByTestId("tab-a").getAttribute("aria-selected")).toBe("true");
    key(screen.getByTestId("tab-a"), "End");
    expect(screen.getByTestId("tab-c").getAttribute("aria-selected")).toBe("true");
    key(screen.getByTestId("tab-c"), "Home");
    expect(screen.getByTestId("tab-a").getAttribute("tabindex")).toBe("0");
    expect(screen.getByTestId("tab-c").getAttribute("tabindex")).toBe("-1");
  });

  it("GlassCard cấp 1/2 + tiêu đề", () => {
    render(<><GlassCard testId="c1" title="Tiêu đề" subtitle="phụ" right={<span>R</span>}>nội dung</GlassCard><GlassCard testId="c2" level={2} /></>);
    expect(screen.getByTestId("c1").className).toContain("ta-card");
    expect(screen.getByTestId("c1").textContent).toContain("Tiêu đề");
    expect(screen.getByTestId("c2").className).toContain("ta-card-2");
  });

  it("GlassKpiStrip: số trắng mặc định, tone khi có", () => {
    render(<GlassKpiStrip testId="k" items={[{ label: "A", value: "1", testId: "k1" }, { label: "B", value: "2", tone: "up", unit: "%", testId: "k2" }]} />);
    expect(screen.getByTestId("k").className).toContain("q-kpi-auto");
    expect(screen.getByTestId("k1").querySelector(".ta-kpi-val")!.className).toBe("ta-kpi-val");
    expect(screen.getByTestId("k2").querySelector(".ta-kpi-val")!.className).toContain("is-up");
    expect(screen.getByTestId("k2").textContent).toContain("2%");
  });

  it("GlassAlert: role theo tone", () => {
    render(<><GlassAlert testId="w" title="Chú ý">x</GlassAlert><GlassAlert testId="n" tone="neutral">y</GlassAlert></>);
    expect(screen.getByTestId("w").getAttribute("role")).toBe("alert");
    expect(screen.getByTestId("w").className).toContain("ta-alert-warn");
    expect(screen.getByTestId("n").getAttribute("role")).toBe("note");
  });

  it("EvidenceBadge: thu gọn mặc định, chữ vẫn ở DOM, bấm mở/đóng, không lan lên cha", () => {
    let parentClicks = 0;
    render(<div onClick={() => { parentClicks++; }}><EvidenceBadge testId="b" kind="descriptive" label="MÔ TẢ" /></div>);
    const b = screen.getByTestId("b");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.textContent).toBe("MÔ TẢ");
    expect(b.getAttribute("title")).toBe("MÔ TẢ");
    expect(b.className).toContain("ev-badge-descriptive");
    fireEvent.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(parentClicks).toBe(0);
  });
});
