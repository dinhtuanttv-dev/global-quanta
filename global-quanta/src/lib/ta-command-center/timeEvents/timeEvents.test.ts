// T-292: chỉ báo Thời điểm và sự kiện — phần thuần (câu đọc, hạn vào, làn). Ca chính là IDC và NTP cuối 12/2026.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../cotuc/vn-trading-calendar";
import type { CorpEvent } from "../../events/calendar";
import type { KqkdCalendar } from "../../kqkd/types";
import { buildLanes, placeText, positioner } from "./lanes";
import { buildTimeEvents, entryTone, lastEntry, parsePrice, readEntry, readLot, shift, upcoming, type BuildInput, type SessionCalendar } from "./model";
import { pastDividends, pctText, readZone, sectorLine, type PriceZone, type SectorContext } from "./extras";
import { parseStore } from "../../../components/MainTabs/TaVnIndex/timeEvents/store";

const HOL = ["2026-01-01", "2027-01-01"], base = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(HOL), rules: new Set(["2027-01-01"]) } as never);
const cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: (a, b) => a <= "2027-01-01" && b >= "2027-01-01" };
const ev = (o: Partial<CorpEvent>) => ({ id: "x", t: "IDC", type: "", group: "", label: "", title: "", disclosed: "2026-12-23", date: "2027-01-05", ex: null, record: null, pay: null, meeting: null, end: null, cash: null, ratio: null, period: null, year: null, changed: null, ...o }) as CorpEvent;
const cash = (o: Partial<CorpEvent> = {}) => ev({ cat: "CASH", ex: "2027-01-05", pay: "2027-01-29", cash: 2000, ...o });
const SWITCH = [
  ev({ type: "lastTradeHnx", cat: "LAST_TRADE", title: "Ngày giao dịch cuối cùng trên HNX", date: "2026-12-23" }),
  ev({ type: "suspend", cat: "HALT", title: "Tạm ngừng để chuyển sang niêm yết trên HOSE", date: "2026-12-24", end: "2026-12-25" }),
  ev({ type: "listedHose", cat: "LISTING", date: "2026-12-28" }),
];
const kq = (row: object, t = "IDC") => ({ current: { quarter: { label: "Q4/2026" }, rows: [{ t, status: "UPCOMING", date: null, expected: "2027-02-03", band: ["2027-01-26", "2027-02-11"], ...row }] }, next: { quarter: { label: "Q1/2027" }, rows: [] } }) as unknown as KqkdCalendar;
const build = (events: CorpEvent[] | null, o: Partial<BuildInput> = {}) => buildTimeEvents({ ticker: "IDC", today: "2026-12-28", minute: 600, exchange: "HOSE", events, kqkd: kq({}), cal, ...o });
const chip = (r: { chips: { text: string }[] }) => r.chips[0]?.text;

describe("chưa có hàng", () => {
  it("IDC: hạn vào 30/12 cho GDKHQ 05/01 (nghỉ 01/01), trạng thái đổi đúng ở từng phiên", () => {
    const m = build([...SWITCH, cash()]), r = readEntry(m);
    expect(chip(r)).toBe("Kịp bán trước mốc");
    expect(r.main).toContain("hàng về chiều 30/12. Hạn vào cuối để còn bán trước GDKHQ 05/01: 30/12");
    expect(r.note).toContain("Lịch nghỉ lễ trong khoảng này là dự kiến");
    expect(["2026-12-30", "2026-12-31", "2027-01-04", "2027-01-05", "2027-01-06"].map((d) => entryTone(m, d))).toEqual(["ok", "late", "late", "none", "none"]);
    expect(chip(readEntry(m, "2026-12-31"))).toBe("Không kịp bán trước mốc");
    expect(chip(readEntry(m, "2027-01-05"))).toBe("Không còn quyền");
    expect(chip(readEntry(m, "2027-01-06"))).toBe("Chưa ghi nhận mốc quyền");
    expect(chip(readEntry(m, "2027-01-01"))).toBe("Thị trường nghỉ");
  });
  it("mua 23/12 trước khi chuyển sàn: hàng về đúng ngày tạm ngừng, bán được từ 28/12; ngày tạm ngừng thì đứng ngoài", () => {
    const m = build([...SWITCH, cash()]);
    expect(readEntry(m, "2026-12-23").main).toContain("hàng về 25/12 nhưng mã tạm ngừng, bán được sớm nhất 28/12");
    expect(chip(readEntry(m, "2026-12-24"))).toBe("Đứng ngoài");
    expect(m.exit).toBeNull();
  });
  it("NTP: GDKHQ ngày mai thì không kịp bán trước mốc, nói rõ vẫn nhận tiền", () => {
    const r = readEntry(build([cash({ ex: "2026-12-29", cash: 5000 })]));
    expect(chip(r)).toBe("Không kịp bán trước mốc"); expect(r.main).toContain("vẫn được nhận 5.000 đ");
  });
  it("hết giờ khớp thì tính cho phiên kế: HOSE 14:45, UPCoM 15:00", () => {
    expect(build([cash()], { minute: 884 }).next).toBe("2026-12-28");
    expect(build([cash()], { minute: 885 }).next).toBe("2026-12-29");
    expect(build([cash()], { minute: 885, exchange: "UPCOM" }).next).toBe("2026-12-28");
    expect(build([cash()], { minute: 900, exchange: "UPCOM" }).next).toBe("2026-12-29");
  });
  it("lệch nguồn: không tính hạn vào", () => {
    const m = build([cash({ check: { level: "CONFLICT" } as never })]), r = readEntry(m);
    expect(chip(r)).toBe("Ngày quyền lệch nguồn"); expect(r.main).not.toContain("Hạn vào"); expect(entryTone(m, "2026-12-29")).toBe("unknown");
  });
  it("tin công bố sau hôm nay chưa được dùng; chốt quyền họp không phải mốc giá", () => {
    expect(build([cash({ disclosed: "2026-12-29" }), SWITCH[2]]).rights).toEqual([]);
    expect(build([ev({ cat: "MEETING", ex: "2027-01-05", meeting: "2027-02-01" })]).rights).toEqual([]);
  });
  it("thiếu dữ liệu khác với không có mốc", () => {
    expect(chip(readEntry(build(null, { corpError: "x" })))).toBe("Thiếu dữ liệu");
    expect(chip(readEntry(build([])))).toBe("Thiếu dữ liệu");
    const r = readEntry(build([SWITCH[2]])); expect(chip(r)).toBe("Chưa ghi nhận mốc quyền"); expect(r.note).toContain("Đây không phải tín hiệu mua");
  });
  it("rời sàn hẳn thì đứng ngoài", () => {
    const r = readEntry(build([ev({ cat: "LAST_TRADE", date: "2027-01-08", title: "Huỷ niêm yết do sáp nhập" })]));
    expect(chip(r)).toBe("Đứng ngoài"); expect(r.main).toContain("mã rời sàn");
  });
  it("ngày KQKD ước tính không đổi trạng thái; quá khoảng thì nói là quá khoảng", () => {
    const near = build([SWITCH[2]], { kqkd: kq({ band: ["2026-12-29", "2026-12-31"], expected: "2026-12-30" }) });
    expect(chip(readEntry(near))).toBe("Chưa ghi nhận mốc quyền"); expect(readEntry(near).note).toContain("Khoảng chờ hàng chạm");
    const late = build([SWITCH[2]], { kqkd: kq({ band: ["2026-12-01", "2026-12-20"], expected: "2026-12-10" }) });
    expect(readEntry(late).note).toContain("đã quá khoảng dự kiến"); expect(late.earnings[0].overdue).toBe(true);
  });
});

describe("đang giữ", () => {
  const m = build([...SWITCH, cash()]), last = { date: "2026-12-23", close: 34000 };
  it("cảnh báo bán chỉ khi đóng cửa dưới mức sai người dùng đặt, và nói hàng bán được chưa", () => {
    expect(readLot(m, { buy: "2026-12-22", stop: 35000, setAt: "2026-12-28" }, last).main).toBe("Đóng cửa 23/12 là 34.000 đ, dưới mức sai 35.000 đ bạn đặt. Bán được ngay.");
    expect(chip(readLot(m, { buy: "2026-12-22", stop: 33000, setAt: "2026-12-28" }, last))).toBe("Theo dõi");
    expect(chip(readLot(m, { buy: "2026-12-28", stop: 35000, setAt: "2026-12-28" }, last))).toBe("Theo dõi"); // giá đóng cửa trước ngày mua không tính
    expect(readLot(m, { buy: "2026-12-28", stop: null, setAt: "2026-12-28" }, last).main).toContain("sớm nhất chiều 30/12");
  });
  it("còn 2 phiên tới phiên cuối còn quyền thì là mốc cần quyết", () => {
    const n = build([...SWITCH, cash()], { today: "2026-12-31" });
    expect(chip(readLot(n, { buy: "2026-12-28", stop: null, setAt: "2026-12-28" }, last))).toBe("Mốc cần quyết");
    expect(chip(readLot(n, { buy: "2026-12-31", stop: null, setAt: "2026-12-31" }, last))).toBe("Theo dõi"); // hàng về sau phiên cuối
  });
  it("qua ngày GDKHQ thì mức sai cũ không so được", () => {
    const n = build([...SWITCH, cash()], { today: "2027-01-05" });
    expect(chip(readLot(n, { buy: "2026-12-28", stop: 35000, setAt: "2026-12-28" }, { date: "2027-01-05", close: 31000 }))).toBe("Cần nhập lại mức sai");
  });
  it("ngày mua là ngày mã tạm ngừng thì bắt nhập lại", () => expect(chip(readLot(m, { buy: "2026-12-24", stop: null, setAt: "2026-12-24" }, last))).toBe("Cần nhập lại"));
});

it("danh sách mốc theo thứ tự ngày", () => {
  expect(upcoming(build([...SWITCH, cash()])).map((u) => u.key)).toEqual(["list", "cum-2027-01-05", "ex-2027-01-05", "kq-KQKD Q4/2026", "pay-2027-01-05"]);
});
it("hạn vào khớp phép đếm tay cho 200 ngày GDKHQ liên tiếp", () => {
  const m = build([SWITCH[2]]); let ex = "2027-01-04", n = 0;
  for (let i = 0; i < 200; i++, ex = shift(cal, ex, 1)) { // hàng về T+2 ≤ phiên cuối còn quyền (ex − 1) ⇒ mua muộn nhất ex − 3
    expect(lastEntry(m, { ex, lastCum: shift(cal, ex, -1), disclosed: null, pay: null, cash: 1, extra: [], conflict: false })).toBe(shift(cal, ex, -3)); n++;
  }
  expect(n).toBe(200);
});
it("giá nhập: nghìn đồng hoặc đồng", () => expect(["32,5", "32.5", "32.500", "32500", "1.250.000", "", "abc", "0"].map(parsePrice)).toEqual([32500, 32500, 32500, 32500, 1250000, null, null, null]));
it("bộ nhớ hỏng thì về mặc định", () => {
  expect(parseStore("{")).toEqual({ mode: "entry", lots: {}, sector: true });
  expect(parseStore(JSON.stringify({ mode: "hold", lots: { IDC: { buy: "2026-12-22", stop: -1, setAt: "x" }, "<b>": { buy: "2026-12-22" }, VNM: { buy: "hôm qua" } } }))).toEqual({ mode: "hold", lots: { IDC: { buy: "2026-12-22", stop: null, setAt: "2026-12-22" } }, sector: true });
  expect(parseStore(JSON.stringify({ sector: false })).sector).toBe(false);
});

describe("làn", () => {
  const dates = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-28"];
  it("vị trí nến: có nến, ngày tạm ngừng, tương lai, cuối tuần, trước nến đầu", () => {
    const p = positioner(dates, "D", cal);
    expect(["2026-12-23", "2026-12-24", "2026-12-28", "2026-12-31", "2027-01-04", "2027-01-05", "2027-01-02", "2026-12-01"].map(p)).toEqual([2, 2.5, 3, 6, 7, 8, 6.5, null]);
  });
  it("khung Tuần: cùng tuần thì cùng nến, tương lai theo số tuần", () => {
    const p = positioner(["2026-12-14", "2026-12-21", "2026-12-28"], "W", cal);
    expect(["2026-12-23", "2026-12-31", "2027-01-05", "2027-01-29"].map(p)).toEqual([1, 2, 3, 6]);
  });
  it("khung Ngày có dải hỏi mua, khung Tuần thì không; thiếu sự kiện thì ghi lý do", () => {
    const m = build([...SWITCH, cash()]), o = { mode: "entry" as const, sel: null, buy: null, compact: false }, d = buildLanes(m, dates, "D", o);
    expect(d.cells.slice(0, 6).map((c) => c.tone)).toEqual(["ok", "ok", "ok", "late", "late", "none"]);
    expect(d.bridge).toEqual({ a: 3, b: 5, label: "bán được từ 30/12" });
    expect([d.rights[0].cum, d.rights[0].ex]).toEqual([7, 8]);
    expect(d.rights[0].entryHalted).toBe(true); // công bố 23/12, phiên kế 24/12 mã đang tạm ngừng
    expect(buildLanes(m, dates, "W", o).cells).toEqual([]);
    expect(buildLanes(build(null, { corpError: "x" }), dates, "D", o).message).toBe("Không tải được lịch sự kiện");
  });
  it("chữ: thử chỗ thứ hai khi chỗ đầu bị chiếm, hết chỗ thì bỏ", () => {
    const taken: [number, number][] = [[100, 150]];
    expect(placeText(taken, 40, 300, [120, 160])).toBe(160); expect(placeText(taken, 40, 300, [170, 270])).toBeNull();
  });
});

describe("T-293 thẻ lịch sử", () => {
  const S = Array.from({ length: 40 }, (_, i) => shift(cal, "2026-10-01", i + 1)), ex = S[20], bars = S.map((date, i) => ({ date, close: i <= 9 ? 100 : i <= 19 ? 110 : 99 })), flat = S.map((date) => ({ date, close: 1000 }));
  const m = (o: Partial<CorpEvent> = {}) => build([cash({ ex, disclosed: S[4], ...o })]);
  it("đo hai đoạn so với VN-Index, đoạn thiếu giá thì để trống", () => {
    const [r] = pastDividends(m(), bars, flat); expect(r.pre).toBeCloseTo(0.1); expect(r.post).toBeCloseTo(-0.1);
    const up = S.map((date, i) => ({ date, close: i < 19 ? 1000 : 1050 })); expect(pastDividends(m(), bars, up)[0].pre).toBeCloseTo(0.05);
    expect(pastDividends(m(), bars.slice(0, 23), flat)[0].post).toBeNull();
    expect(pastDividends(m({ disclosed: null }), bars, flat)[0].pre).toBeNull();
  });
  it("bỏ đợt có chia cổ phiếu, đợt lệch nguồn, đợt chưa tới và đợt ngoài chuỗi giá", () => {
    expect(pastDividends(build([cash({ ex, disclosed: S[4] }), ev({ cat: "STOCK", ex, disclosed: S[4], ratio: 10 })]), bars, flat)).toEqual([]);
    expect(pastDividends(m({ check: { level: "CONFLICT" } as never }), bars, flat)).toEqual([]);
    expect(pastDividends(build([cash()]), bars, flat)).toEqual([]);
    expect(pastDividends(m({ ex: "2020-01-10", disclosed: "2020-01-01" }), bars, flat)).toEqual([]);
  });
  it("chữ số", () => expect([0.0312, -0.111, 0, null].map(pctText)).toEqual(["+3,1%", "−11,1%", "0,0%", "chưa đủ"]));
});

describe("T-293 ngành", () => {
  const s: SectorContext = { ticker: "NT2", dataAsOf: "2026-12-25", sector: { code: "7500", name: "Tiện ích" }, state: "avoid", since: "2026-12-11", sessions: 11, zones: [{ kind: "avoid", from: "2026-12-22", to: null }], top: null, hidden: null };
  it("gọi là đà, không gọi là vùng mua; rổ bị chi phối thì nói lý do", () => {
    expect(sectorLine(s)).toBe("Ngành Tiện ích: đà yếu từ 11/12, tới 25/12. Chỉ là bối cảnh, không đổi trạng thái của mã.");
    expect(sectorLine({ ...s, state: null, hidden: "FPT chiếm 98% rổ ngành, không đại diện cho ngành" })).toBe("Không hiện đà ngành: FPT chiếm 98% rổ ngành, không đại diện cho ngành.");
    expect(sectorLine({ ...s, hidden: "Rổ ngành chỉ có 2 mã" })).toContain("đà ngành: rổ ngành");
  });
  it("dải ngành chỉ vẽ tới ngày dữ liệu", () => {
    const d = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-25", "2026-12-28"], l = buildLanes(build([cash()]), d, "D", { mode: "entry", sel: null, buy: null, compact: false }, { sector: { name: "Tiện ích", asOf: "2026-12-25", zones: s.zones } });
    expect(l.sector!.segs).toEqual([{ a: 0, b: 3, kind: "none" }, { a: 1, b: 3, kind: "avoid" }]);
  });
});

describe("T-294 vùng giá", () => {
  const z = (o: Partial<PriceZone> = {}): PriceZone => ({ ticker: "IDC", date: "2026-12-25", scope: "ELITE", state: "BUY_ZONE", pivot: 23400, stopRef: 22018, zoneLow: 22698, zoneHigh: 24570, missingVi: [], reasonVi: null, ...o });
  const m = build([...SWITCH, cash()]);
  it("trong vùng: chip THĂM DÒ, có khung; giá ra khỏi vùng trong phiên thì nói rõ", () => {
    const r = readZone(m, z(), 22700)!; expect(r.chip).toEqual({ tone: "zone", text: "Vùng xem xét · THĂM DÒ" }); expect(r.note).toBe("Vùng 22.698–24.570 đ, đáy nền 22.018 đ, chốt 25/12."); expect(r.box).toEqual({ lo: 22698, hi: 24570, pivot: 23400, stop: 22018 });
    expect(readZone(m, z(), 25000)!.note).toContain("đã vượt vùng"); expect(readZone(m, z(), 22400)!.note).toContain("xuống dưới vùng"); expect(readZone(m, z(), 22000)!.note).toContain("dưới đáy nền");
    expect(readZone(m, z({ scope: "SOLO" }), 22700)!.note).toContain("tính riêng");
  });
  it("chờ: nói lý do bằng tiếng Việt, giá vừa vào vùng thì vẫn chờ chốt phiên và không vẽ khung", () => {
    const r = readZone(m, z({ state: "IN_BASE", missingVi: ["Giá còn cách pivot 3,5% (vùng mua từ −3%)"] }), 22700)!;
    expect(r.chip.text).toBe("Chờ · trong nền"); expect(r.note).toBe("Giá còn cách điểm phá vỡ 3,5% (vùng xem xét từ −3%), chốt 25/12. Giá 22.700 đ vừa vào vùng, chờ chốt phiên."); expect(r.box).toBeNull();
    for (const s of ["NO_SETUP", "EXTENDED", "COOLING", "REBASING", "FAILED"]) expect(readZone(m, z({ state: s }), 1)!.chip.text).toMatch(/^Chờ · /);
    expect(readZone(m, z({ state: "UNKNOWN", missingVi: ["Chưa đủ 60 phiên giá điều chỉnh"] }), 1)!.chip.text).toBe("Chưa có vùng giá");
    expect(readZone(m, z({ state: "UNKNOWN", missingVi: ["Giá mới tới phiên 2026-12-24, khác phiên của bảng"] }), 1)!.note).toBe("Giá mới tới phiên 24/12, nên chưa xếp được vị trí.");
  });
  it("đúng ngày GDKHQ, mức chốt phiên trước sai gốc giá nên không vẽ; dữ liệu cũ cũng không", () => {
    const n = build([...SWITCH, cash()], { today: "2027-01-05" }), r = readZone(n, z({ date: "2027-01-04" }), 22700)!; expect(r.box).toBeNull(); expect(r.note).toContain("đổi gốc");
    expect(readZone(m, z({ date: "2026-12-15" }), 22700)!.note).toContain("đã cũ");
  });
  it("đứng ngoài, thiếu dữ liệu, hoặc dữ liệu của mã khác thì không nói về vùng giá", () => {
    expect(readZone(build([ev({ type: "suspend", cat: "HALT", date: "2026-12-28" })]), z(), 1)).toBeNull(); expect(readZone(build(null), z(), 1)).toBeNull(); expect(readZone(m, z({ ticker: "NT2" }), 1)).toBeNull(); expect(readZone(m, null, 1)).toBeNull();
    expect(readZone(build([ev({ cat: "LAST_TRADE", date: "2027-01-08", title: "Huỷ niêm yết do sáp nhập" })]), z(), 1)).toBeNull();
  });
  it("khung dừng ở phiên cuối còn quyền; đang giữ, khung Tuần hoặc sát ngày quyền thì không vẽ", () => {
    const d = ["2026-12-22", "2026-12-23", "2026-12-28"], o = { mode: "entry" as const, sel: null, buy: null, compact: false }, zone = { lo: 1, hi: 2, pivot: 1.5, stop: 0.9 };
    expect(buildLanes(m, d, "D", o, { zone }).zone).toMatchObject({ a: 2.5, b: 6.5 }); // phiên cuối còn quyền 04/01
    expect(buildLanes(build([SWITCH[2]]), d, "D", o, { zone }).zone).toMatchObject({ a: 2.5, b: 12.5 });
    expect(buildLanes(m, d, "D", { ...o, mode: "hold" }, { zone }).zone).toBeNull(); expect(buildLanes(m, d, "W", o, { zone }).zone).toBeNull();
    expect(buildLanes(build([cash({ ex: "2026-12-29" })]), d, "D", o, { zone }).zone).toBeNull();
  });
  it("bật hay tắt ngành và vùng giá không đổi câu đọc, màu ô hay làn sự kiện", () => {
    const d = ["2026-12-22", "2026-12-23", "2026-12-28"], o = { mode: "entry" as const, sel: null, buy: null, compact: false };
    const strip = ({ sector: _s, zone: _z, ...x }: ReturnType<typeof buildLanes>) => x;
    expect(strip(buildLanes(m, d, "D", o, { zone: { lo: 1, hi: 2, pivot: 1, stop: 1 }, sector: { name: "x", asOf: "2026-12-25", zones: [] } }))).toEqual(strip(buildLanes(m, d, "D", o)));
  });
});
