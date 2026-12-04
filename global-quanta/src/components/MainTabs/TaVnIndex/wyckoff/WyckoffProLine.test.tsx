import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classicAccumulationSeries } from "../../../../lib/quant-core/__fixtures__/wyckoffSeries";
import { wyckoffPro } from "../../../../lib/quant-core/wyckoffPro/engine";

const bars = classicAccumulationSeries();
vi.mock("../../../../hooks/useElliottHistory", () => ({
  useElliottHistory: (_s: string, tf: string) => ({ data: { asOf: "2026-12-04", bars: tf === "D" ? bars : bars.slice(0, 120) }, error: undefined, isLoading: false, enabled: true }),
}));
import WyckoffProLine, { describePro } from "./WyckoffProLine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("Wyckoff Pro · dòng thử nghiệm", () => {
  it("hiện nhãn thử nghiệm + mô tả Ngày và Tuần, không phải tín hiệu", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<WyckoffProLine symbol="VNINDEX" />));
    const box = el.querySelector('[data-testid="wyckoff-pro"]')!;
    expect(box.textContent).toContain("thử nghiệm");
    expect(box.textContent).toContain("không phải tín hiệu");
    expect(el.querySelector('[data-testid="wyckoff-pro-D"]')?.textContent).toMatch(/^Ngày: /);
    expect(el.querySelector('[data-testid="wyckoff-pro-W"]')?.textContent).toMatch(/^Tuần: /);
    expect(box.textContent).not.toContain("đang tải");
  });

  it("describePro: null → đang tải; cấu trúc hoạt động ghi Phase + range", () => {
    expect(describePro(null)).toBe("đang tải…");
    const r = wyckoffPro(bars, "D");
    const txt = describePro(r);
    if (r.current) expect(txt).toContain(`Phase ${r.current.phase}`);
    else expect(txt).toMatch(/không có cấu trúc/);
  });
});
