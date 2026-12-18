// T-045: ô tìm mã coi mã bậc Mở rộng (FEATURE_UNIVERSE_TIERS) là mã trong danh sách Siêu Quét — không hiện "＋ Thêm vào Danh mục"
// rồi báo "đã thêm" trong khi tab bỏ qua (mã đã có trong bảng).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const h = vi.hoisted(() => ({ tiers: false }));
const it0 = (ticker: string) => ({ ticker, companyName: null, industry: null, smartScore: 50, price: 10_000, changePct: 0 });
vi.mock("../../hooks/useSieuQuetScanner", () => ({ useSieuQuetScanner: () => ({ items: [it0("FPT")], extendedItems: [it0("ABW")] }) }));
vi.mock("../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, universeTiers: h.tiers }) };
});
vi.mock("../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
import { TickerSearch } from "./TickerSearch";

async function typeIn(text: string) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => { root.render(<TickerSearch />); });
  const input = el.querySelector("input")!;
  await act(async () => {
    input.focus();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return { el, root };
}

describe("T-045 — ô tìm mã và bậc Mở rộng", () => {
  afterEach(() => { document.body.innerHTML = ""; h.tiers = false; });
  it("cờ tắt: mã mở rộng là mã ngoài danh sách (có lựa chọn thêm vào danh mục)", async () => {
    const { el, root } = await typeIn("ABW");
    expect(el.querySelector("#tbs-add-ABW")).not.toBeNull();
    expect(el.querySelector("#tbs-ABW")).toBeNull();
    act(() => root.unmount());
  });
  it("cờ bật: mã mở rộng nằm trong danh sách, không có lựa chọn thêm", async () => {
    h.tiers = true;
    const { el, root } = await typeIn("ABW");
    expect(el.querySelector("#tbs-ABW")).not.toBeNull();
    expect(el.querySelector("#tbs-add-ABW")).toBeNull();
    act(() => root.unmount());
  });
});
