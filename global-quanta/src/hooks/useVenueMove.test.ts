// T-251: đọc sàn cũ từ giá trần / sàn công bố của phiên cuối trên HNX; một phiên lỗi thì dùng phiên còn lại, cả hai trống thì báo lỗi (để SWR thử lại).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadVenuesBeforeMove } from "./useVenueMove";

const gw = vi.hoisted(() => ({ byDate: {} as Record<string, unknown> }));
vi.mock("../services/marketDataClient", () => ({
  fetchMarketJson: async (path: string) => {
    const r = gw.byDate[path.split("date=")[1]];
    if (r instanceof Error) throw r;
    return r;
  },
}));
const HNX = { symbol: "SHS", refPrice: 20_000, ceiling: 22_000, floor: 18_000 };
beforeEach(() => { gw.byDate = {}; });

describe("loadVenuesBeforeMove", () => {
  it("đọc phiên 23/12; phiên này lỗi thì lấy 22/12", async () => {
    gw.byDate = { "2026-12-23": { limits: [HNX] }, "2026-12-22": { limits: [] } };
    expect((await loadVenuesBeforeMove()).get("SHS")).toBe("HNX");
    gw.byDate = { "2026-12-23": new Error("503"), "2026-12-22": { limits: [HNX] } };
    expect((await loadVenuesBeforeMove()).get("SHS")).toBe("HNX");
  });
  it("không có dòng nào hoặc cả hai phiên lỗi: ném lỗi, không trả bảng rỗng", async () => {
    gw.byDate = { "2026-12-23": { limits: [] }, "2026-12-22": {} };
    await expect(loadVenuesBeforeMove()).rejects.toThrow("Chưa có giá trần");
    gw.byDate = { "2026-12-23": new Error("503"), "2026-12-22": new Error("503") };
    await expect(loadVenuesBeforeMove()).rejects.toThrow("503");
  });
});
