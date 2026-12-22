// T-192: chip mốc dữ liệu gộp — bình thường một dòng, lệch / chờ phiên thì cảnh báo và nêu từng mốc.
import { describe, expect, it } from "vitest";
import { summarizeStamps } from "./dataStamps";

describe("summarizeStamps", () => {
  it("các mốc phiên cùng ngày: 'Dữ liệu đến 21/12', không cảnh báo; tooltip liệt kê mọi mốc kể cả Tin biết", () => {
    const r = summarizeStamps({ decision: "2026-12-21", candle: "2026-12-21", expected: "2026-12-21", volume: "2026-12-21", known: "2026-12-08T13:36:00Z", knownClock: "20:36" });
    expect(r.text).toBe("Dữ liệu đến 21/12");
    expect(r.warn).toBe(false);
    for (const l of ["Decision 21/12/2026", "Nến 21/12/2026", "Phiên kỳ vọng 21/12/2026", "KL chốt 21/12/2026", "Tin biết 08/12 20:36"]) expect(r.title).toContain(l);
  });
  it("Tin biết khác ngày KHÔNG bị tính là lệch (đó là thời điểm biết tin, không phải phiên)", () => {
    expect(summarizeStamps({ decision: "2026-12-21", known: "2026-11-01T01:00:00Z", knownClock: "08:00" }).warn).toBe(false);
  });
  it("một mốc lệch (nến trễ một phiên): cảnh báo và nêu từng mốc ngay trong chữ", () => {
    const r = summarizeStamps({ decision: "2026-12-21", candle: "2026-12-19", expected: "2026-12-21", volume: "2026-12-21" });
    expect(r.warn).toBe(true);
    expect(r.text).toBe("Mốc lệch · Decision 21/12 · Nến 19/12 · Phiên kỳ vọng 21/12 · KL chốt 21/12");
  });
  it("phiên chưa đóng (pending) cũng cảnh báo dù mốc trùng", () => {
    expect(summarizeStamps({ decision: "2026-12-21", expected: "2026-12-21", pending: true }).warn).toBe(true);
  });
  it("không có mốc nào: câu trung tính, không cảnh báo; mốc rỗng / không hợp lệ bị bỏ qua", () => {
    expect(summarizeStamps({})).toMatchObject({ text: "Chưa có mốc dữ liệu", warn: false });
    expect(summarizeStamps({ decision: "2026-12-21", candle: null, volume: "" }).text).toBe("Dữ liệu đến 21/12");
  });
});
