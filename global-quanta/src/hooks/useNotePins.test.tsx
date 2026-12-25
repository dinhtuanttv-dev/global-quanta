// SN-PIN: hook ghim theo tài khoản — lưu máy ngay, đồng bộ Gateway có phiên bản, 409 gộp thao tác máy này vào bản máy chủ, cờ tắt không gọi gì.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NoteModel } from "./usePatternNotes";

const G = vi.hoisted(() => ({
  server: { pins: {} as Record<string, unknown>, updatedAt: null as string | null },
  calls: [] as { method: string; body?: unknown }[],
  conflictOnce: null as null | { pins: Record<string, unknown>; updatedAt: string },
  n: 0,
  offline: false,
}));
vi.mock("../services/api", () => ({ getAccessToken: async () => "tk", currentUser: () => ({ id: "u1" }) }));
vi.mock("../services/marketDataClient", () => {
  class MarketApiError extends Error { status: number; body: Record<string, unknown>; constructor(status: number, body: Record<string, unknown>) { super("x"); this.status = status; this.body = body; } }
  return {
    MarketApiError,
    isMarketGatewayEnabled: () => true,
    fetchMarketJson: async (_p: string, _q: unknown, init?: { method?: string; body?: string }) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(init.body) : undefined;
      G.calls.push({ method, body });
      if (G.offline) throw new Error("offline");
      if (method === "GET") return { ...G.server };
      if (G.conflictOnce) { const cur = G.conflictOnce; G.conflictOnce = null; G.server = { ...cur }; throw new MarketApiError(409, { current: cur }); }
      if ((body.baseUpdatedAt ?? null) !== G.server.updatedAt) throw new MarketApiError(409, { current: { ...G.server } });
      G.server = { pins: body.pins, updatedAt: `2026-12-25T08:00:0${++G.n}.000Z` };
      return { pins: body.pins, updatedAt: G.server.updatedAt };
    },
  };
});
import { useNotePins } from "./useNotePins";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const PIN = (id: string) => ({ id, source: "patterns", timeframe: "D", title: `MH ${id}`, pinnedAt: "2026-12-25T07:00:00.000Z" });
const M = (id: string) => ({ id, source: "patterns", timeframe: "D", title: `MH ${id}` } as unknown as NoteModel);
type Api = ReturnType<typeof useNotePins>;
let api: Api; const roots: ReturnType<typeof createRoot>[] = [];
function Probe({ on }: { on: boolean }) { api = useNotePins(on); return null; }
async function mount(on = true) { const el = document.createElement("div"); const r = createRoot(el); roots.push(r); await act(async () => { r.render(<Probe on={on} />); }); await flush(); }
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };

beforeEach(() => { localStorage.clear(); G.server = { pins: {}, updatedAt: null }; G.calls = []; G.conflictOnce = null; G.n = 0; G.offline = false; });
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); });

describe("useNotePins", () => {
  it("cờ tắt: không đọc máy chủ, không có ghim, ghim không gọi PUT", async () => {
    G.server = { pins: { VRE: PIN("a") }, updatedAt: "2026-12-25T00:00:00.000Z" };
    await mount(false);
    expect(G.calls).toEqual([]);
    expect(api.pinFor("VRE")).toBeNull();
  });

  it("mở: lấy ghim từ máy chủ (thiết bị khác đã ghim)", async () => {
    G.server = { pins: { VRE: PIN("a") }, updatedAt: "2026-12-25T00:00:00.000Z" };
    await mount();
    expect(api.pinFor("vre")?.id).toBe("a");
  });

  it("ghim -> lưu máy ngay + PUT kèm phiên bản gốc; mở lại (máy mới, cùng tài khoản) vẫn còn; bỏ ghim -> mất", async () => {
    await mount();
    await act(async () => { api.pin("VRE", M("x")); });
    await flush();
    expect(api.pinFor("VRE")?.id).toBe("x");
    const put = G.calls.find((c) => c.method === "PUT")!;
    expect(put.body).toMatchObject({ baseUpdatedAt: null, pins: { VRE: { id: "x", timeframe: "D" } } });
    expect((G.server.pins.VRE as { id: string }).id).toBe("x");
    localStorage.clear(); // máy khác
    await mount();
    expect(api.pinFor("VRE")?.id).toBe("x");
    await act(async () => { api.unpin("VRE"); });
    await flush();
    expect(api.pinFor("VRE")).toBeNull();
    expect(G.server.pins).toEqual({});
  });

  it("409: thiết bị khác vừa ghim mã khác -> giữ cả hai (thao tác máy này áp lên bản máy chủ)", async () => {
    await mount();
    G.conflictOnce = { pins: { FPT: PIN("other-device") }, updatedAt: "2026-12-25T07:59:00.000Z" };
    await act(async () => { api.pin("VRE", M("mine")); });
    await flush();
    expect(Object.keys(G.server.pins).sort()).toEqual(["FPT", "VRE"]);
    expect(api.pinFor("FPT")?.id).toBe("other-device");
    expect(api.pinFor("VRE")?.id).toBe("mine");
  });

  it("mất mạng lúc ghim -> giữ trên máy; lần mở sau áp lên bản máy chủ rồi đẩy", async () => {
    await mount();
    G.offline = true; G.calls = [];
    await act(async () => { api.pin("HPG", M("h")); });
    await flush();
    G.offline = false;
    expect(api.pinFor("HPG")?.id).toBe("h");
    expect(G.calls.some((c) => c.method === "PUT")).toBe(true); // đã thử đẩy và gặp lỗi mạng
    expect(G.server.pins).toEqual({}); // máy chủ chưa nhận
    await mount(); // mở lại cùng máy
    await flush();
    expect((G.server.pins.HPG as { id: string }).id).toBe("h");
  });
});
