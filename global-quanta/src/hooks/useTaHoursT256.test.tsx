// T-256: nến giờ chưa điều chỉnh đủ thì phải nói bằng chữ.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { expect, it, vi } from "vitest";
vi.mock("../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), isMarketGatewayEnabled: () => true }));
import { useTaHours, type TaHours } from "./useTaHours";

it("T-256: priceBasis không phải điều chỉnh -> có lời nhắc; điều chỉnh đủ -> không", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const read = async (priceBasis: string) => {
    let last: TaHours | null = null;
    const Probe = () => { last = useTaHours("FPT", true); return null; };
    vi.stubGlobal("fetch", async () => Response.json({ priceBasis, cols: ["date", "open", "high", "low", "close", "volume"], rows: [["2026-12-25T09:00:00+07:00", 10, 11, 9, 10, 1]], sessions: 1, backfill: { done: true, from: "2024-12-25", target: "2024-12-25", paused: false }, provenance: {} }));
    const root = createRoot(document.createElement("div"));
    await act(async () => { root.render(<SWRConfig value={{ provider: () => new Map() }}><Probe /></SWRConfig>); });
    for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    act(() => root.unmount());
    return (last as unknown as TaHours).note;
  };
  expect(await read("NOMINAL_UNADJUSTED")).toContain("CHƯA điều chỉnh");
  expect(await read("ADJUSTED_CUMULATIVE")).toBeNull();
  vi.unstubAllGlobals();
});
