// T-102 — Trung tâm Dòng tiền v3: 7 khối A–G, 6 câu × 3 chip, bề mặt 3D, khối đóng không tạo request, chỉ số, lint tĩnh.
import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true");
vi.stubEnv("VITE_MARKET_API_BASE_URL", "https://gw.test");
const { default: FlowCenterV3 } = await import("../../src/components/MainTabs/TaVnIndex/flowCenter/FlowCenterV3");
import type { OhlcvBar } from "../../src/lib/ta-command-center/types";
import { series } from "./_fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
const urls: string[] = [];
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); urls.length = 0; });
beforeEach(() => { localStorage.clear(); vi.stubGlobal("fetch", vi.fn(async (u: string) => { urls.push(String(u)); return { ok: false, status: 404, json: async () => ({}) }; })); });
const mount = async (ui: React.ReactElement) => {
  const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el);
  await act(async () => { root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>{ui}</SWRConfig>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
  return el;
};
const q = (el: ParentNode, id: string) => el.querySelector(`[data-testid="${id}"]`);
const click = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); };
const daily = (n = 400): OhlcvBar[] => series(n, 5);
const props = (over: Record<string, unknown> = {}) => ({
  active: true, ticker: "SIM", isIndex: false, timeframe: "D", bars: daily(), dailyBars: daily(), obs: [], fvgs: [],
  flow: { data: null, isLoading: false, error: null }, tapeLoaded: false, onLoadTape: vi.fn(), orderFlow: null as never, foreignNote: null, ...over,
});

describe("FlowCenterV3", () => {
  it("đủ 7 khối A–G, 6 câu × 3 chip, nêu MÔ TẢ / KHÔNG ĐẠT, không từ khuyến nghị / NaN", async () => {
    const el = await mount(<FlowCenterV3 {...props()} />);
    for (const k of "abcdefg") expect(q(el, `qa-block-fc3-${k}`), k).not.toBeNull();
    expect(q(el, "fc3-answers")!.querySelectorAll("article").length).toBe(6);
    expect(q(el, "fc3-answers")!.querySelectorAll(".qa-pill").length).toBe(18);
    const all = (el.textContent ?? "").replace(/\s+/g, " ");
    expect(all).toMatch(/MÔ TẢ/); expect(all).toMatch(/KHÔNG ĐẠT/); expect(all).not.toMatch(/NaN|undefined|Infinity/);
    // Chỉ kiểm từ cấm trên phần MỚI (A, C, G-validation); bảng bằng chứng cũ có nhãn SEPA "SẴN SÀNG MUA".
    const fresh = ["qa-block-fc3-a", "qa-block-fc3-c"].map((id) => q(el, id)!.textContent ?? "").join(" ") + " " + (q(el, "fc3-validation")!.textContent ?? "");
    expect(fresh).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/); expect(fresh).not.toMatch(/\bIV\b|implied/i);
    expect(q(el, "fc3-surface")).not.toBeNull(); expect(q(el, "fc3-canvas")).not.toBeNull();
  });
  it("câu A6 dùng số thật từ chuỗi Ngày (RV20 có giá trị) và câu giới hạn có mặt trong chú thích bề mặt", async () => {
    const el = await mount(<FlowCenterV3 {...props()} />);
    expect(q(el, "fc3-answer-vol")!.textContent).toMatch(/RV20 \d+,\d%\/năm/);
    expect(q(el, "fc3-note")!.textContent).toMatch(/Không cho biết giá sắp tăng hay giảm/);
    expect(q(el, "fc3-summary")!.textContent).toMatch(/RV20/);
  });
  it("đổi chế độ sang Khối lượng theo giá: lưới 26 hàng, lưu lựa chọn; đổi về RV: 6 hàng", async () => {
    const el = await mount(<FlowCenterV3 {...props()} />);
    expect(q(el, "fc3-mode-rv")!.getAttribute("aria-checked")).toBe("true");
    await click(q(el, "fc3-mode-volume"));
    expect(q(el, "fc3-mode-volume")!.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem("gq:flow:surface-mode")).toBe("volume");
    expect(q(el, "fc3-table")!.querySelectorAll("tbody tr").length).toBe(26);
    expect(q(el, "fc3-summary")!.textContent).toMatch(/POC so với giá/);
    await click(q(el, "fc3-mode-rv"));
    expect(q(el, "fc3-table")!.querySelectorAll("tbody tr").length).toBe(6);
  });
  it("nút Đặt lại / + / − và phím mũi tên không ném lỗi; canvas có nhãn truy cập", async () => {
    const el = await mount(<FlowCenterV3 {...props()} />);
    await click(q(el, "fc3-zoom-in")); await click(q(el, "fc3-zoom-out")); await click(q(el, "fc3-reset"));
    const cv = q(el, "fc3-canvas") as HTMLElement;
    await act(async () => { for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "-", "0"]) cv.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    expect(cv.getAttribute("aria-label")).toMatch(/Bề mặt biến động thực hiện/); expect(cv.getAttribute("tabindex")).toBe("0");
  });
  it("khối E đóng thì không gọi flow-pressure; mở thì có gọi (khi cờ áp lực bật)", async () => {
    localStorage.setItem("gq.flow-center.v3.collapsed.1", JSON.stringify(["fc3-e"]));
    await mount(<FlowCenterV3 {...props({ pressure: true })} />);
    expect(urls.some((u) => u.includes("flow-pressure"))).toBe(false);
    document.body.innerHTML = ""; act(() => root?.unmount()); root = null; urls.length = 0; localStorage.clear();
    await mount(<FlowCenterV3 {...props({ pressure: true })} />);
    expect(urls.some((u) => u.includes("flow-pressure"))).toBe(true);
  });
  it("tab không hiện (active=false) thì không gọi API nào", async () => {
    await mount(<FlowCenterV3 {...props({ active: false })} />);
    expect(urls.length).toBe(0);
  });
  it("chỉ số: câu thanh khoản / trạng thái / chủ động ghi không áp dụng, khối E báo không áp dụng, vẫn đủ 6 thẻ và có bề mặt", async () => {
    const el = await mount(<FlowCenterV3 {...props({ isIndex: true, ticker: "VNINDEX" })} />);
    expect(q(el, "fc3-answers")!.querySelectorAll("article").length).toBe(6);
    for (const id of ["liquidity", "state", "aggressor"]) expect(q(el, `fc3-answer-${id}`)!.textContent).toMatch(/Không áp dụng cho chỉ số/);
    expect(q(el, "qa-block-fc3-e")!.textContent).toMatch(/Chỉ số không có dòng lệnh/); expect(q(el, "fc3-canvas")).not.toBeNull();
  });
  it("ít nến Ngày: bề mặt báo chưa đủ nến, vẫn đủ 6 thẻ, không vỡ", async () => {
    const el = await mount(<FlowCenterV3 {...props({ dailyBars: daily(5), bars: daily(5) })} />);
    expect(q(el, "fc3-answers")!.querySelectorAll("article").length).toBe(6); expect(q(el, "fc3-canvas")).toBeNull();
  });
  it("tĩnh: FlowCenterV3 / FlowSurface3D / CSS không dùng gradient, chữ < 11px hay mã màu cứng", () => {
    const dir = path.resolve(__dirname, "../../src/components/MainTabs/TaVnIndex/flowCenter");
    for (const f of ["FlowCenterV3.tsx", "FlowSurface3D.tsx", "flowCenterV3.css"]) {
      const src = readFileSync(path.join(dir, f), "utf8");
      expect(src, f).not.toMatch(/gradient|text-\[(?:[0-9]|10)px\]|#[0-9a-fA-F]{6}\b|font-size:\s*(?:[0-9]|10)px|(?:font|fontSize)\W{1,4}(?:[0-9]|10)px/);
    }
  });
});
