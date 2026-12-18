// T-042 L3: kho luồng chung — một EventSource cho cả trang, đổi mã bằng POST, giữ mã 60 s, watchdog / tự mở lại.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMarketStreamStore, DEBOUNCE_MS, LINGER_MS, REJECT_RETRY_MS, SESSION_WAIT_MS, WATCHDOG_MS } from "./marketStreamStore";

class FakeES {
  static all: FakeES[] = [];
  url: string; readyState = 1; closed = false; onerror: (() => void) | null = null;
  private ls = new Map<string, ((e: Event) => void)[]>();
  constructor(url: string) { this.url = url; FakeES.all.push(this); }
  addEventListener(t: string, fn: (e: Event) => void) { this.ls.set(t, [...(this.ls.get(t) ?? []), fn]); }
  emit(t: string, data: unknown) { for (const fn of this.ls.get(t) ?? []) fn({ data: JSON.stringify(data) } as unknown as Event); }
  close() { this.closed = true; this.readyState = 2; }
  symbols() { return new URL(this.url, "http://x").searchParams.get("symbols")?.split(",") ?? []; }
}

let t = 0;
const posts: { url: string; body: { add: string[]; remove: string[] } }[] = [];
let postStatus = 200;
let postHook: ((url: string) => Promise<{ status: number }>) | null = null;
const mk = () => createMarketStreamStore({
  createSource: (url) => new FakeES(url) as unknown as EventSource,
  post: async (url, body) => { posts.push({ url, body }); return postHook ? postHook(url) : { status: postStatus }; },
  now: () => t,
});
const flush = async (ms = DEBOUNCE_MS + 5) => { await vi.advanceTimersByTimeAsync(ms); };

beforeEach(() => { vi.useFakeTimers(); FakeES.all = []; posts.length = 0; postStatus = 200; postHook = null; t = 1_000_000; });
afterEach(() => { vi.useRealTimers(); });

describe("marketStreamStore", () => {
  it("một luồng cho nhiều bảng; quote chỉ tới bảng có mã đó", async () => {
    const s = mk();
    const a: string[] = [], b: string[] = [];
    s.retain(["FPT", "HPG"], (q) => a.push(q.symbol));
    s.retain(["VCB"], (q) => b.push(q.symbol));
    expect(FakeES.all).toHaveLength(1);
    const es = FakeES.all[0];
    expect(es.symbols()).toEqual(["FPT", "HPG"]);
    es.emit("session", { id: "S1" });
    await flush();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toContain("/api/market/stream/session/S1/symbols");
    expect(posts[0].body).toEqual({ add: ["VCB"], remove: [] });
    es.emit("quote", { symbol: "VCB", price: 1 });
    es.emit("quote", { symbol: "FPT", price: 2 });
    expect(a).toEqual(["FPT"]);
    expect(b).toEqual(["VCB"]);
    s._reset();
  });

  it("cuộn bảng (release rồi retain mã mới): không mở lại luồng; mã cũ giữ 60 s rồi mới POST remove", async () => {
    const s = mk();
    const r1 = s.retain(["FPT", "HPG"], () => {});
    const es = FakeES.all[0];
    es.emit("session", { id: "S1" });
    await flush();
    r1();
    s.retain(["HPG", "SSI"], () => {});
    await flush();
    expect(FakeES.all).toHaveLength(1);
    expect(posts.map((p) => p.body)).toEqual([{ add: ["SSI"], remove: [] }]);
    // Quay lại FPT trong 60 s: không POST gì.
    const r3 = s.retain(["FPT"], () => {});
    await flush();
    expect(posts).toHaveLength(1);
    r3();
    await flush(LINGER_MS + DEBOUNCE_MS + 10);
    expect(posts[posts.length - 1]?.body).toEqual({ add: [], remove: ["FPT"] });
    expect(es.closed).toBe(false);
    s._reset();
  });

  it("mã đổi trước khi có session: gửi phần chênh lệch ngay khi session đến", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    s.retain(["MWG"], () => {});
    await flush();
    expect(posts).toHaveLength(0);
    FakeES.all[0].emit("session", { id: "S9" });
    await flush();
    expect(posts.map((p) => p.body)).toEqual([{ add: ["MWG"], remove: [] }]);
    s._reset();
  });

  it("trình duyệt tự nối lại (session mới): Gateway chỉ biết mã trong URL -> gửi lại phần thêm", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.emit("session", { id: "S1" });
    s.retain(["HPG"], () => {});
    await flush();
    expect(posts).toHaveLength(1);
    es.emit("session", { id: "S2" }); // kết nối lại cùng URL symbols=FPT
    await flush();
    expect(posts[posts.length - 1]).toMatchObject({ body: { add: ["HPG"], remove: [] } });
    expect(posts[posts.length - 1]?.url).toContain("/S2/");
    s._reset();
  });

  it("POST 410 (phiên hết) -> mở lại luồng với đúng danh sách", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    FakeES.all[0].emit("session", { id: "S1" });
    postStatus = 410;
    s.retain(["HPG"], () => {});
    await flush();
    expect(FakeES.all).toHaveLength(2);
    expect(FakeES.all[0].closed).toBe(true);
    expect(FakeES.all[1].symbols().sort()).toEqual(["FPT", "HPG"]);
    s._reset();
  });

  it("watchdog: im lặng > 45 s -> mở lại; ping giữ luồng sống", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.emit("session", { id: "S1" });
    for (let i = 0; i < 6; i++) { t += 10_000; es.emit("ping", Date.now()); await flush(10_000); }
    expect(FakeES.all).toHaveLength(1);
    t += WATCHDOG_MS + 1;
    await flush(10_000);
    expect(FakeES.all).toHaveLength(2);
    expect(es.closed).toBe(true);
    s._reset();
  });

  it("luồng đóng hẳn (onerror, readyState 2) -> tự mở lại sau backoff", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.readyState = 2;
    es.onerror?.();
    await flush(2_100);
    expect(FakeES.all).toHaveLength(2);
    s._reset();
  });

  it("L4: sự kiện quotes [..] (chỉ trường đổi) tới đúng bảng; URL xin batch=1", async () => {
    const s = mk();
    const got: unknown[] = [];
    s.retain(["FPT"], (q) => got.push(q));
    const es = FakeES.all[0];
    expect(new URL(es.url, "http://x").searchParams.get("batch")).toBe("1");
    es.emit("quotes", [{ symbol: "FPT", price: 1 }, { symbol: "HPG", price: 2 }]);
    expect(got).toEqual([{ symbol: "FPT", price: 1 }]);
    s._reset();
  });

  it("bảng mới retain mã đã có trên luồng: nhận ngay bản ĐẦY ĐỦ đã gộp (không chỉ trường đổi)", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.emit("quote", { symbol: "FPT", price: 1, ceiling: 9, floor: 7, bid: [{ price: 1, volume: 1 }] });
    es.emit("quotes", [{ symbol: "FPT", price: 2, bid: [] }]);
    const got: unknown[] = [];
    s.retain(["FPT"], (q) => got.push(q));
    await flush(1);
    expect(got).toEqual([{ symbol: "FPT", price: 2, ceiling: 9, floor: 7, bid: [{ price: 1, volume: 1 }] }]);
    s._reset();
  });

  it("T-043: POST của phiên cũ trả 200 sau khi đã nối lại sang phiên mới -> không sửa danh sách phiên mới, gửi lại cho phiên mới", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.emit("session", { id: "S1" });
    let finish: (v: { status: number }) => void = () => {};
    postHook = () => new Promise((r) => { finish = r; });
    s.retain(["VCB"], () => {});
    await flush();
    expect(posts).toHaveLength(1);
    es.emit("session", { id: "S2" }); // nối lại, Gateway chỉ biết FPT
    postHook = null;
    finish({ status: 200 }); // POST của S1 về muộn
    await flush();
    const last = posts[posts.length - 1];
    expect(last.url).toContain("/S2/");
    expect(last.body).toEqual({ add: ["VCB"], remove: [] });
    s._reset();
  });

  it("T-043: POST 429 / lỗi mạng -> GIỮ luồng (không mở lại), thử lại phần chênh lệch sau 15 s", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    FakeES.all[0].emit("session", { id: "S1" });
    postStatus = 429;
    s.retain(["VCB"], () => {});
    await flush();
    expect(FakeES.all).toHaveLength(1);
    expect(FakeES.all[0].closed).toBe(false);
    postStatus = 200;
    await flush(REJECT_RETRY_MS + 10);
    expect(posts).toHaveLength(2);
    expect(posts[1].body).toEqual({ add: ["VCB"], remove: [] });
    s._reset();
  });

  it("T-043: Gateway không gửi session (tắt cờ) -> đổi mã bằng cách mở lại luồng, tối đa mỗi 10 s", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    FakeES.all[0].emit("quote", { symbol: "FPT", price: 1 });
    s.retain(["VCB"], () => {});
    await flush();
    expect(FakeES.all).toHaveLength(1);
    t += SESSION_WAIT_MS;
    await flush(SESSION_WAIT_MS);
    expect(FakeES.all).toHaveLength(2);
    expect(FakeES.all[1].symbols().sort()).toEqual(["FPT", "VCB"]);
    expect(posts).toHaveLength(0);
    s._reset();
  });

  it("T-043: quote của mã không còn ai cần không vào cache; bản phát lại giữ thời điểm khối ngoại thật", async () => {
    const s = mk();
    s.retain(["FPT"], () => {});
    const es = FakeES.all[0];
    es.emit("quote", { symbol: "HPG", price: 1 }); // không ai cần
    const got: { symbol: string; foreignAt?: number }[] = [];
    s.retain(["HPG"], (q) => got.push(q as never));
    await flush(1);
    expect(got).toEqual([]);
    const at0 = t;
    es.emit("quote", { symbol: "FPT", price: 2, foreignBuyVolume: 10 });
    t += 5 * 60_000;
    const replay: { foreignAt?: number }[] = [];
    s.retain(["FPT"], (q) => replay.push(q as never));
    await flush(1);
    expect(replay[0].foreignAt).toBe(at0);
    s._reset();
  });

  it("không còn ai cần + hết 60 s -> đóng luồng", async () => {
    const s = mk();
    const r = s.retain(["FPT"], () => {});
    FakeES.all[0].emit("session", { id: "S1" });
    r();
    await flush(LINGER_MS + DEBOUNCE_MS + 10);
    expect(FakeES.all[0].closed).toBe(true);
    expect(s.stats().open).toBe(false);
  });
});
