// A5 (C10): lưu cảnh báo giá vào kho theo tài khoản — đọc danh sách mới nhất rồi mới ghi (PUT thay cả danh sách).
import { afterEach, describe, expect, it, vi } from "vitest";

const calls: { path: string; init?: RequestInit }[] = [];
let current: { alerts: Record<string, unknown>[]; maxAlerts?: number } = { alerts: [] };
let token: string | null = "tok";

vi.mock("../../services/marketDataClient", () => ({
  isMarketGatewayEnabled: () => true,
  marketUrl: (p: string) => p,
  fetchMarketJson: async (path: string, _p: unknown, init?: RequestInit) => {
    calls.push({ path, init });
    if (init?.method === "PUT") { current = { ...current, alerts: JSON.parse(String(init.body)).alerts }; return current; }
    return current;
  },
}));
vi.mock("../../services/api", () => ({ getAccessToken: async () => token, currentUser: () => (token ? { id: "u" } : null) }));
vi.mock("swr", () => ({ default: () => ({}), mutate: vi.fn() }));

const { addGenieAlert } = await import("./api");
const draft = { symbol: "VPL", kind: "price" as const, timeframe: "D" as const, label: "AI Thần đèn · VPL đóng cửa ≥ 100.000 đ", condition: { type: "level" as const, price: 100_000, side: "above" as const, close: true as const } };

afterEach(() => { calls.length = 0; current = { alerts: [] }; token = "tok"; });

describe("addGenieAlert", () => {
  it("giữ nguyên cảnh báo khác của tài khoản, thêm một cảnh báo báo-một-lần theo giá đóng cửa", async () => {
    current = { alerts: [{ id: "x1", symbol: "FPT", enabled: true, condition: { type: "level", price: 1, side: "above" } }] };
    expect(await addGenieAlert(draft)).toBe("server");
    expect(calls.map((c) => c.init?.method ?? "GET")).toEqual(["GET", "PUT"]);
    const sent = JSON.parse(String(calls[1].init?.body)).alerts;
    expect(sent).toHaveLength(2);
    expect(sent[0].id).toBe("x1");
    expect(sent[1]).toMatchObject({ symbol: "VPL", kind: "price", timeframe: "D", oneShot: true, enabled: true, source: "mine", channels: { telegram: false }, condition: draft.condition });
    expect((calls[1].init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("trùng -> không ghi; đầy -> không ghi; chưa đăng nhập -> không gọi Gateway", async () => {
    current = { alerts: [{ id: "a", symbol: "VPL", enabled: true, condition: draft.condition }] };
    expect(await addGenieAlert(draft)).toBe("duplicate");
    current = { alerts: [{ id: "a", symbol: "FPT", enabled: true, condition: {} }], maxAlerts: 1 };
    expect(await addGenieAlert(draft)).toBe("full");
    expect(calls.some((c) => c.init?.method === "PUT")).toBe(false);
    calls.length = 0; token = null;
    expect(await addGenieAlert(draft)).toBe("login");
    expect(calls).toHaveLength(0);
  });
});
