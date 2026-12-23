// T-197 Viên kính cực quang: lõi kênh VTV, liên kết Zalo, lưu lựa chọn.
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CHANNEL, VTV_CHANNELS, ZALO_OA_ID, ZALO_PHONE, ZALO_SDK_URL, __resetZaloSdk, loadZaloSdk, channelOf, readAurora, shareText, statusLine, vtvPage, writeAurora, zaloLink } from "./aurora";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe("kênh VTV", () => {
  it("mỗi kênh trỏ đúng trang chính thức vtvgo.vn/channel/<mã>, mã không trùng", () => {
    expect(VTV_CHANNELS.map((c) => c.id)).toEqual(["vtv1", "vtv2", "vtv3", "vtv4", "vtv5", "vtv5-tay-nam-bo", "vtv5-tay-nguyen", "vtv6", "vtv7", "vtv8", "vtv9", "vtv10"]);
    expect(new Set(VTV_CHANNELS.map((c) => c.id)).size).toBe(VTV_CHANNELS.length);
    for (const c of VTV_CHANNELS) expect(vtvPage(c.id)).toBe(`https://vtvgo.vn/channel/${c.id}`);
  });
  it("mã lạ / chuỗi chèn đường dẫn -> về VTV1, không ghép chuỗi tuỳ ý vào URL", () => {
    for (const bad of ["", "vtv99", "../../evil", "vtv1?x=1", "javascript:alert(1)"]) {
      expect(vtvPage(bad)).toBe("https://vtvgo.vn/channel/vtv1");
      expect(channelOf(bad).id).toBe("vtv1");
    }
  });
});

describe("Zalo", () => {
  it("liên kết zalo.me theo số chủ dự án, bỏ ký tự không phải số", () => {
    expect(ZALO_PHONE).toBe("0917416689");
    expect(zaloLink()).toBe("https://zalo.me/0917416689");
    expect(zaloLink("0917 416 689")).toBe("https://zalo.me/0917416689");
    expect(zaloLink("0917-416-689<script>")).toBe("https://zalo.me/0917416689");
  });
  it("nội dung chép: câu hỏi + câu trả lời, cắt độ dài; báo lỗi có trạng thái", () => {
    const at = new Date("2026-12-23T08:00:00Z");
    const a = shareText("answer", { question: "FPT thế nào?", answer: "x".repeat(2000), at });
    expect(a).toContain("Hỏi: FPT thế nào?");
    expect(a).toContain("Đáp: " + "x".repeat(1500));
    expect(a).not.toContain("x".repeat(1501));
    expect(shareText("answer", { at })).toContain("Chưa có câu trả lời.");
    const r = shareText("report", { state: "offline", question: "VNM?", at });
    expect(r).toContain("Báo lỗi / góp ý");
    expect(r).toContain("Trạng thái: offline");
    expect(r).toContain("Câu hỏi cuối: VNM?");
  });
});

describe("lưu lựa chọn", () => {
  it("mặc định: đóng, VTV1, TV tắt", () => {
    expect(readAurora(null)).toEqual({ open: false, channel: DEFAULT_CHANNEL, tv: "off" });
    expect(readAurora(mem())).toEqual({ open: false, channel: "vtv1", tv: "off" });
  });
  it("nhớ mở/đóng + kênh, KHÔNG nhớ đang phát (mở lại Thần đèn không tự phát TV)", () => {
    const s = mem();
    writeAurora(s, { open: true, channel: "vtv3", tv: "theater" });
    expect(JSON.parse(s.m.get("gq:genie:aurora")!)).toEqual({ open: true, channel: "vtv3" });
    expect(readAurora(s)).toEqual({ open: true, channel: "vtv3", tv: "off" });
  });
  it("dữ liệu hỏng / kênh lạ -> mặc định an toàn", () => {
    const s = mem(); s.setItem("gq:genie:aurora", "{oops");
    expect(readAurora(s)).toEqual({ open: false, channel: "vtv1", tv: "off" });
    s.setItem("gq:genie:aurora", JSON.stringify({ open: "yes", channel: "abc", tv: "pip" }));
    expect(readAurora(s)).toEqual({ open: false, channel: "vtv1", tv: "off" });
  });
  it("dòng trạng thái theo máy trạng thái Thần đèn", () => {
    expect(statusLine("listening")).toBe("Thần đèn đang nghe");
    expect(statusLine("thinking")).toBe("Thần đèn đang nghĩ");
    expect(statusLine("speaking")).toBe("Thần đèn đang trả lời");
    expect(statusLine("granting")).toBe("Thần đèn đang trả lời");
    expect(statusLine("offline")).toBe("Thần đèn đang ngoại tuyến");
    expect(statusLine("idle")).toBe("Thần đèn sẵn sàng");
  });
});

describe("loadZaloSdk (T-197b)", () => {
  const fakeWin = () => {
    const scripts: Array<{ src: string; onload?: () => void; onerror?: () => void; remove: () => void; dataset: Record<string, string>; async: boolean }> = [];
    const w = {
      ZaloSocialSDK: undefined as undefined | { reload: () => void },
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) as unknown as number,
      clearTimeout: (t: number) => clearTimeout(t),
      document: { createElement: () => { const s = { src: "", dataset: {}, async: false, remove: () => {} } as (typeof scripts)[number]; scripts.push(s); return s; }, head: { appendChild: () => {} } },
    };
    return { w, scripts };
  };
  it("tải đúng tệp chính thức sp.zalo.me một lần; tải xong có SDK -> true", async () => {
    __resetZaloSdk();
    const { w, scripts } = fakeWin();
    const a = loadZaloSdk(w as never), b = loadZaloSdk(w as never);
    expect(scripts.length).toBe(1);
    expect(scripts[0].src).toBe(ZALO_SDK_URL);
    expect(ZALO_SDK_URL).toBe("https://sp.zalo.me/plugins/sdk.js");
    w.ZaloSocialSDK = { reload: () => {} };
    scripts[0].onload!();
    expect(await a).toBe(true); expect(await b).toBe(true);
  });
  it("đã có SDK -> gọi reload để gắn khung mới, không tải lại", async () => {
    __resetZaloSdk();
    const { w, scripts } = fakeWin();
    const reload = vi.fn(); w.ZaloSocialSDK = { reload };
    expect(await loadZaloSdk(w as never)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1); expect(scripts.length).toBe(0);
  });
  it("lỗi mạng / bị chặn -> false và lần sau được thử lại", async () => {
    __resetZaloSdk();
    const { w, scripts } = fakeWin();
    const a = loadZaloSdk(w as never); scripts[0].onerror!();
    expect(await a).toBe(false);
    void loadZaloSdk(w as never); expect(scripts.length).toBe(2);
  });
  it("quá thời hạn -> false", async () => {
    __resetZaloSdk();
    const { w } = fakeWin();
    expect(await loadZaloSdk(w as never, 20)).toBe(false);
  });
  it("mã OA của dự án", () => { expect(ZALO_OA_ID).toBe("4010132723232997194"); });
});
