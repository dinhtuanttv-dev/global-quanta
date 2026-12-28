import { describe, expect, it } from "vitest";
import { DEFAULT_LAST, GROUP_OF, GROUPS, readView, VIEW_KEY, VIEWS } from "./cotucNav";

describe("F1 — điều hướng PHÂN TÍCH CƠ BẢN", () => {
  it("3 tab con theo thứ tự Kết quả kinh doanh · Cổ tức · Lịch sự kiện & khung thời gian", () => {
    expect(GROUPS.map((g) => g.id)).toEqual(["kqkd", "cotuc", "timeline"]);
    expect(GROUPS.map((g) => g.label)).toEqual(["Kết quả kinh doanh", "Cổ tức", "Lịch sự kiện & khung thời gian"]);
  });

  it("giữ đủ các mục còn dùng và đặt đúng chỗ đã duyệt", () => {
    for (const old of ["timeline", "screener", "calendar-v3", "timing-v3", "earnings"] as const) expect(old in GROUP_OF).toBe(true);
    expect("ranking" in GROUP_OF).toBe(false); // T-277: gỡ "Xếp hạng xác suất"
    expect(GROUP_OF.seasonality).toBe("kqkd"); // Mùa vụ KQKD -> Kết quả kinh doanh (đã duyệt)
    expect(GROUP_OF.earnings).toBe("kqkd");
    expect(GROUP_OF.timeline).toBe("timeline");
    expect(VIEWS.filter((v) => GROUP_OF[v.id] === "timeline")).toHaveLength(0); // Timeline không có mục con mới
    expect(VIEWS.filter((v) => GROUP_OF[v.id] === "kqkd").map((v) => v.id)).toEqual(["quality", "earnings", "seasonality", "kqkd-calendar"]);
    expect(DEFAULT_LAST.kqkd).toBe("quality"); // F5: Chất lượng KQKD mở mặc định trong tab Kết quả kinh doanh
    expect(VIEWS.filter((v) => GROUP_OF[v.id] === "cotuc").map((v) => v.id)).toEqual(["screener", "calendar-v3", "timing-v3"]); // LSK7: gỡ "Lưu trữ (bản cũ)"
  });

  it("mặc định mở Lịch sự kiện & khung thời gian; nhớ mục cuối; dữ liệu lưu hỏng hoặc sai nhóm thì bỏ qua", () => {
    expect(readView(null)).toEqual({ view: "timeline", last: DEFAULT_LAST });
    const store = (v: unknown) => ({ getItem: (k: string) => (k === VIEW_KEY ? (typeof v === "string" ? v : JSON.stringify(v)) : null) });
    expect(readView(store({ view: "seasonality", last: { kqkd: "seasonality" } })).view).toBe("seasonality");
    expect(readView(store({ view: "seasonality", last: { kqkd: "seasonality" } })).last.kqkd).toBe("seasonality");
    expect(readView(store({ view: "xyz" })).view).toBe("timeline");
    expect(readView(store("{hỏng")).view).toBe("timeline");
    expect(readView(store({ view: "ranking", last: { kqkd: "ranking" } })).last.kqkd).toBe("quality"); // mục sai nhóm bị bỏ
    expect(readView(store({ view: "ranking", last: { cotuc: "ranking" } }))).toEqual({ view: "screener", last: DEFAULT_LAST }); // đang nhớ mục đã gỡ -> Bộ lọc
    expect(readView({ getItem: () => { throw new Error("chặn storage"); } }).view).toBe("timeline");
  });
});
