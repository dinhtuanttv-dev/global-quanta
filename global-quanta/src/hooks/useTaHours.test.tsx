// T-252: đọc /ta-hours, báo thật độ dài lịch sử, và rơi về nến phút 30 phiên khi Gateway chưa có route.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), isMarketGatewayEnabled: () => true }));
import { parseTaHours, useTaHours, type TaHours } from "./useTaHours";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const cols = ["date", "open", "high", "low", "close", "volume"], row = (h: string) => [`2026-12-25T${h}:00+07:00`, 10, 11, 9, 10.5, 100];
const body = (backfill: object, extra = {}) => ({ symbol: "FPT", priceBasis: "ADJUSTED_CUMULATIVE", cols, rows: [row("09:00"), row("13:00")], sessions: 1, backfill: { done: true, from: "2024-12-25", target: "2024-12-25", paused: false, ...backfill }, provenance: { live: false, stale: false, ...extra } });

describe("parseTaHours", () => {
  it("bỏ dòng hỏng; sai dạng thì ném lỗi", () => {
    expect(parseTaHours({ ...body({}), rows: [row("09:00"), ["rác", 1, 1, 1, 1, 1], [row("10:00")[0], 0, 1, 1, 1, 1]] }).bars.map((b) => b.close)).toEqual([10.5]);
    expect(() => parseTaHours({ cols: ["x"], rows: [] })).toThrow();
    expect(() => parseTaHours(null)).toThrow();
  });
});

describe("useTaHours", () => {
  let root: ReturnType<typeof createRoot> | null = null, last: TaHours | null = null, urls: string[] = [];
  const Probe = ({ on }: { on: boolean }) => { last = useTaHours("FPT", on); return null; };
  const run = async (on: boolean, reply: (url: string) => Response) => {
    vi.stubGlobal("fetch", (u: string) => { urls.push(String(u)); return Promise.resolve(reply(String(u))); });
    const el = document.createElement("div"); root = createRoot(el);
    await act(async () => { root!.render(<SWRConfig value={{ provider: () => new Map() }}><Probe on={on} /></SWRConfig>); });
    for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };
  beforeEach(() => { urls = []; last = null; });
  afterEach(() => { act(() => root?.unmount()); root = null; vi.unstubAllGlobals(); });

  it("tắt: không gọi mạng", async () => {
    await run(false, () => new Response("{}"));
    expect(urls).toEqual([]);
    expect(last).toMatchObject({ bars: [], isLoading: false, error: null, note: null });
  });
  it("đủ lịch sử: không có lời nhắc; đang tải phần cũ / nguồn lỗi: nói rõ đã có từ ngày nào", async () => {
    await run(true, () => Response.json(body({})));
    expect(last).toMatchObject({ note: null, sessions: 1, fallback: false });
    act(() => root!.unmount());
    await run(true, () => Response.json(body({ done: false, from: "2026-10-26" })));
    expect(last!.note).toBe("Đang tải thêm lịch sử, đã có từ 26/10/2026");
    act(() => root!.unmount());
    await run(true, () => Response.json(body({ done: false, paused: true, from: "2026-10-26" })));
    expect(last!.note).toBe("Nguồn đang lỗi, lịch sử mới có từ 26/10/2026");
  });
  it("Gateway chưa có route (404): dùng nến phút 30 phiên và ghi rõ số phiên", async () => {
    await run(true, (u) => (u.includes("/ta-hours") ? new Response("{}", { status: 404 }) : Response.json({ bars: [{ date: row("09:00")[0], open: 10, high: 11, low: 9, close: 10, volume: 1 }], sessions: ["2026-12-25"], priceBasis: "ADJUSTED_CUMULATIVE" })));
    expect(urls.some((u) => u.includes("/ta-intraday") && u.includes("days=30"))).toBe(true);
    expect(last).toMatchObject({ fallback: true, note: "Mới có 1 phiên gần nhất", error: null });
    expect(last!.bars).toHaveLength(1);
  });
});
