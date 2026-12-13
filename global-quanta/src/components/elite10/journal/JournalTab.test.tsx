// J1 + JK (13/12/2026): luồng khoá Nhật ký trên giao diện với Gateway giả — đặt mật khẩu, mã dự phòng hiện một lần, mã mở khoá chỉ trong bộ nhớ,
// Gateway báo hết phiên -> về màn khoá và xoá dữ liệu đã giải mã; dưới 30 vòng không hiện tỷ lệ thắng.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";

const G = vi.hoisted(() => ({
  calls: [] as { path: string; method: string; headers: Record<string, string>; body: unknown }[],
  passwordSet: false, fills: [] as unknown[], expire: false,
}));

vi.mock("../../../services/marketDataClient", async () => {
  const real = await vi.importActual<typeof import("../../../services/marketDataClient")>("../../../services/marketDataClient");
  const fetchMarketJson = async (path: string, _p: unknown, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    G.calls.push({ path, method: init?.method ?? "GET", headers, body });
    const p = path.replace("/api/elite/journal", "");
    if (path === "/api/elite/risk") return { date: "2026-12-12", label: "DESCRIPTIVE", available: false, reasonVi: "Chưa đủ phiên." };
    if (p === "/status") return { available: true, passwordSet: G.passwordSet, lockedUntil: null, totp: false, recoveryLeft: 10, kekMismatch: false, session: { idleMs: 600000, maxMs: 7200000 } };
    if (p === "/setup") { G.passwordSet = true; return { token: "tok-1", expiresAt: new Date(Date.now() + 600000).toISOString(), maxAt: "", idleMs: 600000, recoveryCodes: Array.from({ length: 10 }, (_, i) => `AAAA-BBBB-00${String(i).padStart(2, "0")}`) }; }
    if (p === "/lock") return { ok: true };
    if (G.expire) throw new real.MarketApiError("Phiên Nhật ký đã hết, mở khoá lại.", 401, { journalLocked: true });
    if (p === "/fills/import") return { added: 1, duplicates: 0, rejected: [], rejectedCount: 0 };
    if (p === "/fills") return { fills: G.fills, sessionExpiresAt: new Date(Date.now() + 600000).toISOString() };
    if (p === "/settings") return { settings: { feeRate: 0.0015, taxRate: 0.001, capital: null, rules: { requireStop: true, maxRiskPct: 0.02, maxOpenPositions: 10, noAveragingDown: true } } };
    throw new real.MarketApiError("không có", 404, {});
  };
  return { ...real, fetchMarketJson, getOhlcv: vi.fn() };
});
vi.mock("../../../services/api", () => ({ getAccessToken: async () => "access-1", AUTH_SIGNOUT_EVENT: "gq:auth-signout" }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => ({ data: null }) }));
vi.mock("../../../hooks/elite10/useEliteCenter", async () => {
  const real = await vi.importActual<typeof import("../../../hooks/elite10/useEliteCenter")>("../../../hooks/elite10/useEliteCenter");
  return { ...real, useEliteDecision: () => ({ data: null }) };
});

import JournalTab from "./JournalTab";
import { forgetJournalSession, isJournalUnlocked } from "../../../services/journalApi";

const tick = () => act(async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0)); });
const ui = () => <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}><JournalTab /></SWRConfig>;
const submit = (el: Element) => act(() => { el.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const fill = (id: string, ticker: string, side: "B" | "S", date: string, price: number) => ({ id, ticker, side, date, qty: 1000, price, fee: 0, tax: 0, stop: side === "B" ? price * 0.93 : null });

beforeEach(() => { G.calls = []; G.passwordSet = false; G.fills = []; G.expire = false; forgetJournalSession(); });
afterEach(() => cleanup());

describe("JournalTab — khoá riêng", () => {
  it("lần đầu: đặt mật khẩu (≥ 10 ký tự, khớp) -> mã dự phòng hiện một lần -> mở Nhật ký; mã chỉ nằm trong bộ nhớ", async () => {
    render(ui());
    await tick();
    expect(screen.getByTestId("journal-lock").textContent).toContain("Đặt mật khẩu Nhật ký");
    // Khi khoá vẫn xem được rủi ro danh mục Elite (dữ liệu công khai).
    expect(screen.getByTestId("elite-risk-na")).toBeTruthy();
    const submitBtn = screen.getByTestId("journal-submit") as HTMLButtonElement;
    fireEvent.change(screen.getByTestId("journal-password"), { target: { value: "ngan" } });
    expect(submitBtn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("journal-password"), { target: { value: "mat-khau-rieng-1" } });
    fireEvent.change(screen.getByTestId("journal-password2"), { target: { value: "mat-khau-rieng-2" } });
    expect(submitBtn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("journal-password2"), { target: { value: "mat-khau-rieng-1" } });
    expect(submitBtn.disabled).toBe(false);
    submit(screen.getByTestId("journal-lock"));
    await tick();
    expect(G.calls.find((c) => c.path.endsWith("/setup"))?.body).toEqual({ password: "mat-khau-rieng-1" });
    expect(screen.getByTestId("journal-recovery-codes").textContent).toContain("AAAA-BBBB-0000");
    expect(isJournalUnlocked()).toBe(true);
    await act(async () => { fireEvent.click(screen.getByTestId("journal-recovery-done")); });
    await tick();
    expect(screen.getByTestId("journal-tab")).toBeTruthy();
    expect(screen.queryByTestId("journal-recovery-codes")).toBeNull();
    const fillsCall = G.calls.find((c) => c.path.endsWith("/fills"))!;
    expect(fillsCall.headers["x-journal-token"]).toBe("tok-1");
    expect(fillsCall.headers.authorization).toBe("Bearer access-1");
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(document.cookie).not.toContain("tok-1");
  });

  it("dưới 30 vòng đã đóng: chỉ hiện số vòng, không hiện tỷ lệ thắng", async () => {
    G.passwordSet = true;
    G.fills = [fill("a", "FPT", "B", "2026-11-02", 100000), fill("b", "FPT", "S", "2026-11-10", 110000), fill("c", "HPG", "B", "2026-11-03", 30000), fill("d", "HPG", "S", "2026-11-12", 27000)];
    render(ui());
    await tick();
    // Mở khoá thẳng bằng API (luồng nhập mật khẩu đã kiểm ở test trên).
    const { journalApi } = await import("../../../services/journalApi");
    G.passwordSet = true;
    await act(async () => { await journalApi.setup("mat-khau-rieng-1"); });
    await tick();
    expect(screen.getByTestId("journal-n").textContent).toContain("2");
    expect(screen.getByTestId("journal-not-enough").textContent).toContain("30");
    expect(screen.queryByTestId("journal-winrate")).toBeNull();
    expect(screen.getAllByTestId("journal-episode").length).toBe(2);
  });

  it("Gateway báo hết phiên -> về màn khoá, xoá mã trong bộ nhớ", async () => {
    G.passwordSet = true;
    render(ui());
    await tick();
    const { journalApi } = await import("../../../services/journalApi");
    G.expire = true;
    await act(async () => { await journalApi.setup("mat-khau-rieng-1"); });
    await tick();
    expect(isJournalUnlocked()).toBe(false);
    expect(screen.getByTestId("journal-tab-locked")).toBeTruthy();
    expect(screen.queryByTestId("journal-tab")).toBeNull();
  });

  it("nhập tay: giá 95.5 / 95.500 đọc như file CSV, gửi giờ khớp để hai lệnh giống nhau cùng ngày không bị coi là trùng", async () => {
    G.passwordSet = true;
    render(ui());
    await tick();
    const { journalApi } = await import("../../../services/journalApi");
    await act(async () => { await journalApi.setup("mat-khau-rieng-1"); });
    await tick();
    await act(async () => { fireEvent.click(document.getElementById("journal-fills-tab")!); });
    await tick();
    fireEvent.change(screen.getByTestId("journal-manual-ticker"), { target: { value: "fpt" } });
    fireEvent.change(screen.getByTestId("journal-manual-qty"), { target: { value: "1.000" } });
    fireEvent.change(screen.getByTestId("journal-manual-price"), { target: { value: "95.500" } });
    fireEvent.change(screen.getByTestId("journal-manual-stop"), { target: { value: "88.5" } });
    fireEvent.change(screen.getByTestId("journal-manual-time"), { target: { value: "10:15:00" } });
    submit(screen.getByTestId("journal-manual"));
    await tick();
    const sent = (G.calls.find((c) => c.path.endsWith("/fills/import"))!.body as { fills: Record<string, unknown>[] }).fills[0];
    expect(sent).toMatchObject({ ticker: "FPT", qty: 1000, price: 95_500, stop: 88.5 });
    expect(sent.time).toMatch(/^10:15(:00)?$/); // Gateway nhận HH:MM hoặc HH:MM:SS
  });

  it("nút Khoá: gửi mã để Gateway thu hồi rồi xoá khỏi bộ nhớ", async () => {
    G.passwordSet = true;
    render(ui());
    await tick();
    const { journalApi } = await import("../../../services/journalApi");
    await act(async () => { await journalApi.setup("mat-khau-rieng-1"); });
    await tick();
    await act(async () => { fireEvent.click(screen.getByTestId("journal-lock-btn")); });
    await tick();
    const lockCall = G.calls.find((c) => c.path.endsWith("/lock"))!;
    expect(lockCall.headers["x-journal-token"]).toBe("tok-1");
    expect(isJournalUnlocked()).toBe(false);
    expect(screen.getByTestId("journal-tab-locked")).toBeTruthy();
  });
});
