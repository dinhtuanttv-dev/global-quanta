// T-259 — công tắc bật sau khi trang đã mở: quay lại trang là thấy; Gateway đang khởi động lại không làm mất phần đang hiện, và tự thử lại.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useMarketFeatures } from "./useMarketFeatures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>, seen = false, answer: () => Response, calls = 0;
const json = (steps: boolean) => () => new Response(JSON.stringify({ mtfBaseMap: true, mtfBaseSteps: steps }), { status: 200 });
const down = () => new Response("khởi động lại", { status: 502 });
function Probe() { seen = useMarketFeatures().mtfBaseSteps; return null; }
const mount = async (first: () => Response) => {
  answer = first; calls = 0; vi.stubGlobal("fetch", vi.fn(async () => { calls++; return answer(); }));
  root = createRoot(document.createElement("div"));
  await act(async () => { root.render(<SWRConfig value={{ provider: () => new Map() }}><Probe /></SWRConfig>); });
  await pass(50);
};
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const back = async () => { await act(async () => { window.dispatchEvent(new Event("focus")); }); await pass(50); };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("cờ bật sau khi trang đã mở: quay lại trang thì thấy, không cần tải lại", async () => {
  await mount(json(false));
  expect(seen).toBe(false);
  answer = json(true); await pass(6 * 60_000); await back();
  expect(seen).toBe(true);
});
it("chuyển qua lại liên tục không hỏi dồn", async () => {
  await mount(json(true));
  await pass(10_000);
  for (let i = 0; i < 5; i++) await back();
  expect(calls).toBe(1);
});
it("mở trang đúng lúc Gateway khởi động lại: tự thử lại rồi hiện", async () => {
  await mount(down);
  expect(seen).toBe(false);
  answer = json(true); await pass(60_000);
  expect(seen).toBe(true);
});
it("đang hiện mà Gateway khởi động lại: phần đang hiện vẫn còn", async () => {
  await mount(json(true));
  answer = down; await pass(6 * 60_000); await back();
  expect([seen, calls > 1]).toEqual([true, true]);
});
