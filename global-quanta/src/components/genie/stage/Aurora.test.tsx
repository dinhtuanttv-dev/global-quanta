// T-197 Viên kính cực quang: nút ngọc, viên kính, TV thu nhỏ.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuroraCapsule, AuroraGem, AuroraPip, ZaloDock, type AuroraCapsuleProps } from "./Aurora";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// happy-dom tải thật trang trong iframe -> tắt để test không gọi mạng vtvgo.vn.
const hd = (window as unknown as { happyDOM?: { settings: { disableIframePageLoading: boolean } } }).happyDOM;
if (hd) hd.settings.disableIframePageLoading = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); return c; };
const rerender = (ui: ReactElement) => act(() => { root!.render(ui); });
const $ = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => { expect(el).not.toBeNull(); act(() => { el!.click(); }); };
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.restoreAllMocks(); });

const base = (o: Partial<AuroraCapsuleProps> = {}): AuroraCapsuleProps => ({
  state: "idle", subtitle: null, still: false, muted: true, panel: "wishes", knowOn: false,
  aurora: { open: true, channel: "vtv1", tv: "off" }, lastQuestion: null, lastAnswer: null,
  onAurora: vi.fn(), onPanel: vi.fn(), onToggleMuted: vi.fn(), onToggleStill: vi.fn(), onMic: vi.fn(), ...o,
});

describe("AuroraGem", () => {
  it("bấm -> gọi mở/thu gọn; aria theo trạng thái; chấm đỏ chỉ khi TV đang phát", () => {
    const t = vi.fn();
    const c = render(<AuroraGem open={false} live={false} onToggle={t} />);
    const b = $(c, "genie-aurora-gem")!;
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.getAttribute("aria-label")).toContain("Mở Viên kính cực quang");
    expect($(c, "genie-aurora-live")).toBeNull();
    click(b); expect(t).toHaveBeenCalledTimes(1);
    rerender(<AuroraGem open live onToggle={t} />);
    expect($(c, "genie-aurora-gem")!.getAttribute("aria-expanded")).toBe("true");
    expect($(c, "genie-aurora-live")).not.toBeNull();
  });
});

describe("AuroraCapsule", () => {
  it("TV tắt: chỉ ảnh bìa, CHƯA tải iframe; bấm ảnh bìa -> xem lớn", () => {
    const p = base();
    const c = render(<AuroraCapsule {...p} />);
    expect($(c, "genie-aurora-iframe")).toBeNull();
    expect($(c, "genie-aurora-play")!.textContent).toContain("VTV1");
    click($(c, "genie-aurora-play"));
    expect(p.onAurora).toHaveBeenCalledWith({ tv: "theater" });
  });

  it("xem lớn: iframe trang kênh VTVgo chính thức, sandbox không cho điều hướng trang cha", () => {
    const c = render(<AuroraCapsule {...base({ aurora: { open: true, channel: "vtv3", tv: "theater" } })} />);
    const f = $(c, "genie-aurora-iframe") as HTMLIFrameElement;
    expect(f).not.toBeNull();
    expect(f.getAttribute("src")).toBe("https://vtvgo.vn/channel/vtv3");
    const sb = f.getAttribute("sandbox")!;
    expect(sb).toContain("allow-scripts");
    expect(sb).not.toContain("allow-top-navigation");
    expect($(c, "genie-aurora-theater")).not.toBeNull();
  });

  it("đổi kênh qua ô chọn -> onAurora({channel})", () => {
    const p = base();
    const c = render(<AuroraCapsule {...p} />);
    const sel = $(c, "genie-aurora-channel") as HTMLSelectElement;
    act(() => { sel.value = "vtv4"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(p.onAurora).toHaveBeenCalledWith({ channel: "vtv4" });
  });

  it("lối tắt nối thẳng vào nút cũ: Khói / Đèn nhớ / Đọc to / Hoạt ảnh / mic / Thu gọn", () => {
    const p = base({ panel: "mood" });
    const c = render(<AuroraCapsule {...p} />);
    expect($(c, "genie-aurora-mood")!.getAttribute("aria-pressed")).toBe("true");
    expect($(c, "genie-aurora-knowledge")).toBeNull(); // knowOn=false -> không hiện, như thanh cũ
    click($(c, "genie-aurora-mood")); expect(p.onPanel).toHaveBeenCalledWith("mood");
    click($(c, "genie-aurora-ledger")); expect(p.onPanel).toHaveBeenCalledWith("ledger");
    expect($(c, "genie-aurora-voice")!.textContent).toBe("Đọc to · Tắt");
    click($(c, "genie-aurora-voice")); expect(p.onToggleMuted).toHaveBeenCalledTimes(1);
    click($(c, "genie-aurora-motion")); expect(p.onToggleStill).toHaveBeenCalledTimes(1);
    click($(c, "genie-aurora-mic")); expect(p.onMic).toHaveBeenCalledTimes(1);
    click($(c, "genie-aurora-collapse")); expect(p.onAurora).toHaveBeenCalledWith({ open: false });
    click($(c, "genie-aurora-pip-cover")); expect(p.onAurora).toHaveBeenCalledWith({ tv: "pip", open: false });
  });

  it("trạng thái + sóng theo máy Thần đèn", () => {
    const c = render(<AuroraCapsule {...base({ state: "speaking", subtitle: "VN-Index đi ngang" })} />);
    expect($(c, "genie-aurora-status")!.textContent).toBe("Thần đèn đang trả lời");
    expect(c.querySelector(".gn-aurora-wave")!.getAttribute("data-active")).toBe("true");
    expect(c.textContent).toContain("VN-Index đi ngang");
  });

  it("Zalo · Nhắn chủ dự án: mở zalo.me/0917416689 ở cửa sổ mới, không chép gì", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    const c = render(<AuroraCapsule {...base()} />);
    click($(c, "genie-aurora-zalo"));
    expect($(c, "genie-aurora-zalo-menu")).not.toBeNull();
    expect(($(c, "genie-aurora-zalo-answer") as HTMLButtonElement).disabled).toBe(true); // chưa có câu trả lời
    click($(c, "genie-aurora-zalo-chat"));
    expect(open).toHaveBeenCalledWith("https://zalo.me/0917416689", "_blank", "noopener,noreferrer");
    expect(write).not.toHaveBeenCalled();
    expect($(c, "genie-aurora-zalo-menu")).toBeNull();
  });

  it("Zalo · Gửi câu trả lời: chép câu hỏi + đáp rồi mở Zalo, báo đã chép", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    const c = render(<AuroraCapsule {...base({ lastQuestion: "FPT thế nào?", lastAnswer: "FPT đang tích luỹ." })} />);
    click($(c, "genie-aurora-zalo"));
    await act(async () => { $(c, "genie-aurora-zalo-answer")!.click(); });
    expect(write).toHaveBeenCalledTimes(1);
    const text = (write.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain("Hỏi: FPT thế nào?");
    expect(text).toContain("Đáp: FPT đang tích luỹ.");
    expect(open).toHaveBeenCalledWith("https://zalo.me/0917416689", "_blank", "noopener,noreferrer");
    expect($(c, "genie-aurora-toast")!.textContent).toContain("Đã chép");
  });

  it("chép bị chặn: vẫn mở Zalo, báo bằng chữ", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => { throw new Error("denied"); }) }, configurable: true });
    const c = render(<AuroraCapsule {...base()} />);
    click($(c, "genie-aurora-zalo"));
    await act(async () => { $(c, "genie-aurora-zalo-report")!.click(); });
    expect(open).toHaveBeenCalledTimes(1);
    expect($(c, "genie-aurora-toast")!.textContent).toContain("không cho chép");
  });
});

describe("AuroraPip", () => {
  it("phát trang kênh ở góc; phóng to / tắt", () => {
    const ex = vi.fn(), cl = vi.fn();
    const c = render(<AuroraPip channel="vtv2" onExpand={ex} onClose={cl} />);
    expect(($(c, "genie-aurora-iframe") as HTMLIFrameElement).getAttribute("src")).toBe("https://vtvgo.vn/channel/vtv2");
    click($(c, "genie-aurora-pip-expand")); expect(ex).toHaveBeenCalledTimes(1);
    click($(c, "genie-aurora-pip-close")); expect(cl).toHaveBeenCalledTimes(1);
  });
});

describe("Zalo OA trong trang (T-197b)", () => {
  it("có onZaloChat: menu thêm 'Chat ngay tại đây' ở đầu; bấm -> onZaloChat(true); dòng app đổi thành 'Mở ứng dụng Zalo'", () => {
    const on = vi.fn();
    const c = render(<AuroraCapsule {...base({ zaloChat: "off", onZaloChat: on })} />);
    click($(c, "genie-aurora-zalo"));
    const items = [...$(c, "genie-aurora-zalo-menu")!.querySelectorAll("button")].map((b) => b.getAttribute("data-testid"));
    expect(items[0]).toBe("genie-aurora-zalo-embed");
    expect($(c, "genie-aurora-zalo-chat")!.textContent).toBe("Mở ứng dụng Zalo");
    click($(c, "genie-aurora-zalo-embed"));
    expect(on).toHaveBeenCalledWith(true);
  });

  it("đang chat: nút 'Đang chat', dòng trạng thái theo từng bước, menu có 'Đóng khung chat Zalo'", () => {
    const on = vi.fn();
    const c = render(<AuroraCapsule {...base({ zaloChat: "loading", onZaloChat: on })} />);
    expect($(c, "genie-aurora-zalo")!.textContent).toContain("Đang chat");
    expect($(c, "genie-aurora")!.getAttribute("data-zalo")).toBe("on");
    expect($(c, "genie-aurora-zalo-status")!.textContent).toContain("Đang mở khung chat Zalo");
    rerender(<AuroraCapsule {...base({ zaloChat: "ready", onZaloChat: on })} />);
    expect($(c, "genie-aurora-zalo-status")!.textContent).toContain("góc phải dưới");
    click($(c, "genie-aurora-zalo"));
    expect($(c, "genie-aurora-zalo-embed")).toBeNull();
    click($(c, "genie-aurora-zalo-embed-close"));
    expect(on).toHaveBeenCalledWith(false);
  });

  it("đang chat: 'Gửi câu trả lời' chỉ chép để dán vào khung, KHÔNG mở thêm ứng dụng", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    const c = render(<AuroraCapsule {...base({ zaloChat: "ready", onZaloChat: vi.fn(), lastQuestion: "VNM?", lastAnswer: "VNM đi ngang." })} />);
    click($(c, "genie-aurora-zalo"));
    await act(async () => { $(c, "genie-aurora-zalo-answer")!.click(); });
    expect(write).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it("lỗi tải: báo bằng chữ + 'Mở ứng dụng' (zalo.me) + 'Thử lại' (tắt rồi bật lại)", () => {
    vi.useFakeTimers();
    try {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      const on = vi.fn();
      const c = render(<AuroraCapsule {...base({ zaloChat: "error", onZaloChat: on })} />);
      expect($(c, "genie-aurora-zalo-status")!.textContent).toContain("Không mở được khung chat Zalo");
      click($(c, "genie-aurora-zalo-fallback"));
      expect(open).toHaveBeenCalledWith("https://zalo.me/0917416689", "_blank", "noopener,noreferrer");
      click($(c, "genie-aurora-zalo-retry"));
      act(() => { vi.runAllTimers(); });
      expect(on.mock.calls).toEqual([[false], [true]]);
    } finally { vi.useRealTimers(); }
  });
});

describe("ZaloDock", () => {
  it("div khung chat đúng mã OA, không tự bật", () => {
    const c = render(<ZaloDock onStatus={() => {}} load={() => new Promise(() => {})} />);
    const w = $(c, "genie-zalo-widget")!;
    expect(w.className).toBe("zalo-chat-widget");
    expect(w.getAttribute("data-oaid")).toBe("4010132723232997194");
    expect(w.getAttribute("data-autopopup")).toBe("0");
  });

  it("tải xong + Zalo chèn iframe -> loading rồi ready", async () => {
    const st = vi.fn();
    let ok!: (v: boolean) => void;
    const c = render(<ZaloDock onStatus={st} load={() => new Promise<boolean>((r) => { ok = r; })} />);
    expect(st).toHaveBeenLastCalledWith("loading");
    $(c, "genie-zalo-widget")!.appendChild(document.createElement("iframe"));
    await act(async () => { ok(true); await Promise.resolve(); });
    expect(st).toHaveBeenLastCalledWith("ready");
  });

  it("mã Zalo bị chặn -> error", async () => {
    const st = vi.fn();
    render(<ZaloDock onStatus={st} load={async () => false} />);
    await act(async () => { await Promise.resolve(); });
    expect(st).toHaveBeenLastCalledWith("error");
  });

  it("tải được nhưng Zalo không chèn khung trong thời hạn -> error", async () => {
    const st = vi.fn();
    render(<ZaloDock onStatus={st} load={async () => true} waitMs={50} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(st).toHaveBeenLastCalledWith("error");
  });
});
