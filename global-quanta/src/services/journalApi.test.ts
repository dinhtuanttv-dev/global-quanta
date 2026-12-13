// Phiên Nhật ký phía trình duyệt: tự khoá đúng lúc hết hạn (không chờ lần gọi kế tiếp) và khoá ngay khi đăng xuất trên cùng trang.
import { afterEach, describe, expect, it, vi } from "vitest";

const EXP = vi.hoisted(() => ({ ms: 600_000 }));
vi.mock("./marketDataClient", async () => {
  const real = await vi.importActual<typeof import("./marketDataClient")>("./marketDataClient");
  return { ...real, fetchMarketJson: async (path: string) => {
    if (path.endsWith("/unlock")) return { token: "tok", expiresAt: new Date(Date.now() + EXP.ms).toISOString(), maxAt: "", idleMs: 600_000 };
    if (path.endsWith("/fills")) return { fills: [], sessionExpiresAt: new Date(Date.now() + EXP.ms).toISOString() };
    return { ok: true };
  } };
});
vi.mock("./api", () => ({ getAccessToken: async () => "access-1", AUTH_SIGNOUT_EVENT: "gq:auth-signout" }));

import { forgetJournalSession, isJournalUnlocked, journalApi } from "./journalApi";

afterEach(() => { forgetJournalSession(); vi.useRealTimers(); });

describe("phiên Nhật ký trên trang", () => {
  it("tự khoá khi tới hạn phiên mà không cần gọi Gateway; mỗi lần gọi thành công thì dời hạn", async () => {
    vi.useFakeTimers();
    await journalApi.unlock("mat-khau-rieng-1");
    expect(isJournalUnlocked()).toBe(true);
    await vi.advanceTimersByTimeAsync(400_000);
    await journalApi.fills(); // Gateway dời hạn thêm 10 phút từ lúc này
    await vi.advanceTimersByTimeAsync(400_000);
    expect(isJournalUnlocked()).toBe(true);
    await vi.advanceTimersByTimeAsync(200_001);
    expect(isJournalUnlocked()).toBe(false);
  });
  it("đăng xuất trên cùng trang -> khoá Nhật ký ngay", async () => {
    await journalApi.unlock("mat-khau-rieng-1");
    expect(isJournalUnlocked()).toBe(true);
    window.dispatchEvent(new Event("gq:auth-signout"));
    expect(isJournalUnlocked()).toBe(false);
  });
});
