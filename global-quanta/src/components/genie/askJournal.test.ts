// T-108: câu hỏi AI Thần đèn chỉ gửi kèm mã mở khoá Nhật ký khi bật brainAssistJournal, đã đăng nhập và Nhật ký đang mở trên trang này.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tok = { access: "acc-1" as string | null, journal: "jt-1" as string | null };
vi.mock("../../services/api", () => ({ currentUser: () => null, getAccessToken: async () => tok.access }));
vi.mock("../../services/journalApi", () => ({ journalTokenForAsk: () => tok.journal }));
vi.mock("../../services/marketDataClient", () => ({ fetchMarketJson: vi.fn(), isMarketGatewayEnabled: () => true, marketUrl: (p: string) => `https://gw.test${p}` }));

import { askGenie } from "./api";
import { parseMarketFeatures } from "../../hooks/useMarketFeatures";

describe("askGenie + Nhật ký", () => {
  let calls: { url: string; headers: Record<string, string> }[] = [];
  beforeEach(() => {
    calls = []; tok.access = "acc-1"; tok.journal = "jt-1";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: { headers: Record<string, string> }) => { calls.push({ url, headers: init.headers }); return new Response(JSON.stringify({ text: "ok" }), { status: 200 }); }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("mặc định (công tắc tắt): không gửi mã Nhật ký, y như cũ", async () => {
    await askGenie("nhật ký của tôi");
    expect(calls[0].headers["x-journal-token"]).toBeUndefined();
    expect(calls[0].headers.authorization).toBe("Bearer acc-1");
  });
  it("bật + đã đăng nhập + Nhật ký mở: gửi mã", async () => {
    await askGenie("nhật ký của tôi", undefined, { withJournal: true });
    expect(calls[0].headers["x-journal-token"]).toBe("jt-1");
  });
  it("bật nhưng Nhật ký khoá hoặc chưa đăng nhập: không gửi", async () => {
    tok.journal = null;
    await askGenie("a", undefined, { withJournal: true });
    tok.journal = "jt-1"; tok.access = null;
    await askGenie("b", undefined, { withJournal: true });
    expect(calls.map((c) => c.headers["x-journal-token"])).toEqual([undefined, undefined]);
  });
  it("công tắc brainAssistJournal cần cả brainAssist và journal", () => {
    expect(parseMarketFeatures({ brainAssistJournal: true }).brainAssistJournal).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true, journal: true, brainAssistJournal: true }).brainAssistJournal).toBe(true);
    expect(parseMarketFeatures({}).brainAssistJournal).toBe(false);
  });
});
