// Lựa chọn đã lưu, lịch tuần và biên độ sàn của lớp Nền giá.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../../../lib/cotuc/vn-trading-calendar";
import { buildBaseMaps } from "../../../../lib/quant-core/base-map/frames";
import { analyze3 } from "../../../../lib/quant-core/mtf3/frame";
import { FPT, MRNA, PICTURE_DAY, upTo } from "../../../../lib/quant-core/base-map/testkit";
import { DEFAULT_BM_LAYERS } from "../../../../lib/ta-command-center/chart/baseMapScene";
import { cleanBmPrefs, firstListing, limitPctOf, toSaved, weekEnded } from "./baseMapPrefs";

const vnHolidayCalendar = makeVnTradingCalendar(null);

describe("Nền giá · lựa chọn đã lưu", () => {
  it("chưa có gì / dữ liệu hỏng: giai đoạn theo MA150 như ảnh mẫu, tham số gốc", () => {
    for (const raw of [null, undefined, 3, "x", [], { layers: 5, params: "?", stageSource: 1 }]) {
      const p = cleanBmPrefs(raw);
      expect([p.stageSource, p.params.stopAtrK]).toEqual(["ma150", 0.5]);
      expect(p.layers).toEqual({ ...DEFAULT_BM_LAYERS });
    }
  });
  it("giữ phần đọc được, bỏ khoá lạ, kẹp tham số", () => {
    const p = cleanBmPrefs({ stageSource: "mtf3", layers: { vcp: true, stop: "có", la: true }, params: { stopAtrK: 99 } });
    expect([p.stageSource, p.layers.vcp, p.layers.stop, p.params.stopAtrK]).toEqual(["mtf3", true, DEFAULT_BM_LAYERS.stop, 3]);
    expect("la" in p.layers).toBe(false);
  });
});

it("chỉ lưu phần khác mặc định, đọc lại đủ; bản lưu đầy đủ kiểu cũ vẫn đọc được", () => {
  const d = cleanBmPrefs(null), p = { ...d, layers: { ...d.layers, vcp: true }, params: { ...d.params, hvRatio: 2 } };
  expect(toSaved(d)).toEqual({});
  expect(toSaved(p)).toEqual({ layers: { vcp: true }, params: { hvRatio: 2 } });
  expect(cleanBmPrefs(JSON.parse(JSON.stringify(toSaved(p))))).toEqual(p);
  expect(cleanBmPrefs(JSON.parse(JSON.stringify(p)))).toEqual(p);
});
it("ngày niêm yết: sự kiện niêm yết sớm nhất của đúng mã đó", () => {
  const events = [{ cat: "LISTING", date: "2021-03-02" }, { cat: "CASH", date: "2015-01-01" }, { cat: "LISTING", date: "2018-06-05" }];
  expect(firstListing({ ticker: "ABC", events }, "abc")).toBe("2018-06-05");
  expect(firstListing({ ticker: "XYZ", events }, "ABC")).toBeNull();
  expect(firstListing({ ticker: "ABC", events: [] }, "ABC")).toBeNull();
  expect(firstListing(null, "ABC")).toBeNull();
});

describe("Nền giá · tuần đã hết", () => {
  it("thứ Sáu thường: hết; giữa tuần: chưa", () => {
    expect(weekEnded("2026-12-18", vnHolidayCalendar)).toBe(true);
    expect(weekEnded("2026-12-16", vnHolidayCalendar)).toBe(false);
  });
  it("tuần nghỉ lễ kết thúc sớm (thứ Năm 31/12/2026, thứ Sáu là Tết Dương lịch): đã hết", () => {
    expect(weekEnded("2026-12-31", vnHolidayCalendar)).toBe(true);
    expect(weekEnded("2026-12-30", vnHolidayCalendar)).toBe(false);
  });
  it("mã ngừng giao dịch giữa tuần: sang tuần sau thì tuần đó đã hết", () => {
    expect(weekEnded("2026-12-23", vnHolidayCalendar, "2026-12-25")).toBe(false);
    expect(weekEnded("2026-12-23", vnHolidayCalendar, "2026-12-28")).toBe(true);
  });
  it("ngày hỏng: không đoán", () => expect(weekEnded("x", vnHolidayCalendar)).toBe(null));
});

it("biên độ sàn theo tên sàn; chỉ số, UPCoM và sàn lạ: không xét", () => {
  expect(["HOSE", "HNX", "UPCoM", "OTC", null].map((x) => limitPctOf(x, false))).toEqual([7, 10, null, null, null]);
  expect(limitPctOf("HOSE", true)).toBe(null);
});

describe("Nền giá · chọn giai đoạn của MTF v3", () => {
  const OPT = { lastClosed: true, weekClosed: true, priceBasis: "ADJUSTED_CUMULATIVE" };
  it.each([["MRNA", upTo(MRNA, PICTURE_DAY), 5], ["FPT", FPT, 2]] as const)("%s: cùng danh sách nền với quy tắc MA150", (_n, bars, count) => {
    const ma = buildBaseMaps(bars, OPT).D, mtf = buildBaseMaps(bars, { ...OPT, stages: { D: analyze3(bars).D.stage.stage } }).D;
    const list = (d: typeof ma) => [...d.bases, ...(d.current ? [d.current] : [])].map((b) => [b.label, b.startDate, b.endDate, b.pivot]);
    expect(mtf.stage.source).toBe("external");
    expect(list(ma).length).toBe(count);
    expect(list(mtf)).toEqual(list(ma));
    expect(mtf.stop.now).toBe(ma.stop.now);
  });
});
