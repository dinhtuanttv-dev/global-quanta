// T-312 (cờ taTimeRefine): kiểm gốc giá của mức sai, câu ngắn, % cổ tức, hạn mua cuối. Mỗi ca kiểm cả khi tắt cờ.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../cotuc/vn-trading-calendar";
import type { CorpEvent } from "../../events/calendar";
import { buildLanes, paintLanes, paintStop, type LaneExtras } from "./lanes";
import { anchorFor, buildTimeEvents, readEntry, readLot, refMoved, shift, stopState, upcoming, type Close, type Lot, type PriceCheck, type SessionCalendar } from "./model";
import { fitSay, sayEntry, sayLot } from "./say";
import type { Issue } from "./shares";

const base = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2026-01-01", "2027-01-01"]), rules: new Set() } as never), cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: () => false };
const ev = (o: Partial<CorpEvent> = {}) => ({ id: "x", t: "AAA", cat: "CASH", type: "", title: "", disclosed: "2026-12-10", date: "2027-01-05", ex: "2027-01-05", record: null, pay: "2027-01-29", meeting: null, end: null, cash: 2000, ratio: null, ...o }) as CorpEvent;
const make = (events: CorpEvent[] | null = [ev()], o: { today?: string; minute?: number; refine?: boolean; error?: string } = {}) => buildTimeEvents({ ticker: "AAA", today: o.today ?? "2026-12-28", minute: o.minute ?? 600, exchange: "HOSE", events, corpError: o.error ?? null, kqkd: null, cal, refine: o.refine ?? true });
const old = ev({ cat: "LISTING", ex: null, date: "2020-01-01", cash: null, pay: null }); // mã có lịch sử nhưng kho chưa có đợt quyền mới
const bar = (date: string, close: number): Close => ({ date, close });
const chk = (o: Partial<PriceCheck> = {}): PriceCheck => ({ basis: "ADJUSTED_CUMULATIVE", bars: [], ref: null, exchange: "HOSE", issues: [], ...o });
const hold = (m: ReturnType<typeof make>, lot: Lot, last: Close, c: PriceCheck | null) => { const r = readLot(m, lot, last, true, c); return { r, say: sayLot(m, lot, r), chip: r.chips[0].text }; };

describe("thiếu đợt quyền không còn thành cảnh báo bán", () => {
  const lot: Lot = { buy: "2026-12-15", stop: 34000, setAt: "2026-12-22", at: { date: "2026-12-21", close: 35500, basis: "ADJUSTED_CUMULATIVE" } }, m = make([old], { today: "2026-12-28" });
  const adj = [bar("2026-12-21", 17900), bar("2026-12-24", 17900), bar("2026-12-25", 17800)];
  it("LSG: chuỗi đã điều chỉnh, mốc lúc đặt lệch → vàng, không báo bán; bỏ kiểm thì báo bán như cũ", () => {
    const h = hold(m, lot, adj[2], chk({ bars: adj })); expect(h.chip).toBe("Kiểm lại mức sai"); expect(h.say.tone).toBe("late"); expect(h.say.forms.join()).not.toMatch(/bán/);
    expect(hold(m, lot, adj[2], null).chip).toBe("Cảnh báo bán");
  });
  it("cùng gốc thì cảnh báo bán vẫn còn, kể cả lệch 0,3% do làm tròn", () => { for (const k of [35500, 35600]) { const b = [bar("2026-12-21", k), bar("2026-12-25", 33000)]; expect(hold(m, lot, b[1], chk({ bars: b })).chip).toBe("Cảnh báo bán"); } });
  it("chuỗi chưa điều chỉnh: phiên giảm quá biên độ sàn cũng là đổi gốc; giảm sàn thật thì không", () => {
    const raw = [bar("2026-12-21", 35500), bar("2026-12-22", 35500), bar("2026-12-23", 35500), bar("2026-12-24", 35500), bar("2026-12-25", 17900)];
    expect(hold(m, lot, raw[4], chk({ bars: raw })).chip).toBe("Kiểm lại mức sai");
    const floor = [...raw.slice(0, 4), bar("2026-12-25", 33050)]; expect(hold(m, lot, floor[4], chk({ bars: floor })).chip).toBe("Cảnh báo bán");
  });
  it("giá dự phòng: vẫn cảnh báo và nói chưa đối chiếu; phục hồi thì so lại được", () => {
    const b = [bar("2026-12-21", 35500), bar("2026-12-25", 33000)], h = hold(m, lot, b[1], chk({ bars: b, basis: "NOMINAL_UNADJUSTED" }));
    expect(h.chip).toBe("Cảnh báo bán"); expect(h.r.main).toContain("Chưa đối chiếu được gốc giá"); expect(hold(m, lot, b[1], chk({ bars: b })).r.main).not.toContain("đối chiếu");
    expect(stopState(m, { ...lot, at: { ...lot.at!, basis: "SSI_LATEST_EVENT_ADJUSTED" } }, chk({ bars: adj }))).toEqual({ kind: "unverified" });
  });
  it("lô cũ không có mốc: y như trước", () => { const { at: _a, ...plain } = lot, b = [bar("2026-12-21", 17900), bar("2026-12-25", 17800)]; expect(readLot(m, plain, b[1], true, chk({ bars: b }))).toEqual(readLot(m, plain, b[1], true)); });
  it("thiếu lịch: vẫn báo, độ dài nào cũng nói chưa kiểm quyền; giá đổi gốc thì vàng", () => {
    const x = make(null, { error: "x" }), b = [bar("2026-12-21", 35500), bar("2026-12-25", 33000)], h = hold(x, lot, b[1], chk({ bars: b })); expect(h.chip).toBe("Dưới mức sai"); for (const f of h.say.forms) expect(f).toMatch(/chưa kiểm/);
    expect(hold(x, lot, adj[2], chk({ bars: adj })).chip).toBe("Kiểm lại mức sai");
  });
});

describe("giá tham chiếu", () => {
  const m = make([old], { today: "2026-12-28" }), bars = [bar("2026-12-24", 35000), bar("2026-12-25", 35500)];
  it("lệch đóng cửa phiên trước → đổi gốc; UPCoM, bảng giá phiên cũ, thiếu nến thì không kết luận", () => {
    expect(refMoved(m, chk({ bars, ref: 17900 }))).toBe(true); expect(refMoved(m, chk({ bars, ref: 35500 }))).toBe(false); expect(refMoved(m, chk({ bars, ref: 17900, exchange: "UPCOM" }))).toBe(false);
    expect(refMoved(m, chk({ bars, ref: 35000 }))).toBe(false); expect(refMoved(m, chk({ bars: bars.slice(0, 1), ref: 17900 }))).toBe(false); expect(refMoved(m, chk({ bars }))).toBe(false);
  });
  it("mức sai đặt đúng hôm đổi gốc không bị nghi, và không lưu mốc", () => { const lot: Lot = { buy: "2026-12-15", stop: 17000, setAt: "2026-12-28" }, c = chk({ bars, ref: 17900 }); expect(stopState(m, lot, c)).toBeNull(); expect(stopState(m, { ...lot, setAt: "2026-12-25" }, c)).toEqual({ kind: "moved" }); expect(anchorFor(m, bars[1], c)).toBeNull(); expect(anchorFor(m, bars[1], chk({ bars }))).toEqual({ date: "2026-12-25", close: 35500, basis: "ADJUSTED_CUMULATIVE" }); });
});

it("PVC: quyền mua giá phát hành từ thị giá trở lên không bắt nhập lại; giá thấp hơn, thiếu giá hoặc kèm tiền thì vẫn bắt", () => {
  const r = ev({ cat: "RIGHTS", ex: "2026-12-18", cash: null, pay: null, ratio: 50 }), m = make([r]), lot: Lot = { buy: "2026-12-10", stop: 9500, setAt: "2026-12-10" }, bars = [bar("2026-12-17", 9800), bar("2026-12-25", 9000)];
  const is = (price: number | null) => chk({ bars, issues: [{ ex: "2026-12-18", cat: "RIGHTS", ratio: 50, price } as Issue] });
  expect(hold(m, lot, bars[1], is(10000)).chip).toBe("Cảnh báo bán"); for (const c of [is(8000), is(null), null]) expect(hold(m, lot, bars[1], c).chip).toBe("Cần nhập lại mức sai");
  expect(hold(make([r, ev({ ex: "2026-12-18", cash: 500 })]), lot, bars[1], is(10000)).chip).toBe("Cần nhập lại mức sai");
});

describe("câu", () => {
  const lot: Lot = { buy: "2026-12-24", stop: null, setAt: "2026-12-24" }, at = (minute: number, refine = true, today = "2026-12-28") => { const m = make([old], { today, minute, refine }); return sayLot(m, lot, readLot(m, lot, null, true)).forms[0]; };
  it("ngày hàng về: sáng nói từ chiều nay, chiều nói bán được ngay, tối hôm trước nói chiều hôm sau", () => { expect(at(600)).toContain("bán được từ chiều nay"); expect(at(800)).toContain("bán được ngay"); expect(at(900, true, "2026-12-25")).toContain("từ chiều 28/12"); expect(at(600, false)).toContain("bán được ngay"); });
  const ask = (m: ReturnType<typeof make>, d: string) => sayEntry(m, d, readEntry(m, d)).forms, short = (f: string[]) => f[f.length - 1];
  it("câu ngắn đủ năm trường hợp, luôn có chữ Nếu; câu dài thêm hạn cuối", () => {
    const m = make(); expect([short(ask(m, "2026-12-30")), short(ask(m, "2026-12-31")), short(ask(m, "2027-01-05")), short(ask(m, "2027-01-06")), short(ask(make([ev({ check: { level: "CONFLICT" } } as never)]), "2026-12-30"))]).toEqual(["Nếu 30/12: kịp bán", "Nếu 31/12: không kịp", "Nếu 05/01: hết quyền", "Nếu 06/01: chưa thấy quyền", "Nếu 30/12: lệch nguồn"]);
    expect(ask(m, "2026-12-29")[0]).toBe("Nếu mua 29/12: hàng về chiều 31/12, kịp bán trước GDKHQ 05/01, hạn cuối 30/12"); for (const f of ask(m, "2026-12-29")) expect(f).toMatch(/^Nếu/); expect(ask(m, "2026-12-31").join()).not.toContain("hạn cuối");
  });
  it("đúng ngày GDKHQ, đợt sau không bị đợt vừa hết che", () => { const two = [ev({ ex: "2026-12-28" }), ev({ ex: "2027-01-08" })], l: Lot = { ...lot, buy: "2026-12-15" }, f = (refine: boolean) => { const m = make(two, { refine }); return sayLot(m, l, readLot(m, l, null, true)).forms.join(); }; expect(f(true)).toContain("07/01"); expect(f(false)).toContain("25/12"); });
  it("chọn câu cho 156 px", () => expect(fitSay(sayEntry(make(), "2026-12-30", readEntry(make(), "2026-12-30")), 156, (t) => t.length * 6.5)).toBe("Nếu 30/12: kịp bán"));
});

describe("mốc và làn", () => {
  const dates: string[] = []; for (let d = "2026-10-15"; d <= "2026-12-28"; d = shift(cal, d, 1)) dates.push(d);
  const lanes = (m: ReturnType<typeof make>, e: LaneExtras = {}, compact = false) => buildLanes(m, dates, "D", { mode: "entry", sel: null, buy: null, compact }, { v2: { clear: 0, stop: null }, ...e });
  const draw = (s: ReturnType<typeof lanes>, W = 840) => { const out: [string, string, number][] = []; let fill = ""; const c = new Proxy({} as Record<string, unknown>, { set: (_o, k, v) => { if (k === "fillStyle") fill = String(v); return true; }, get: (_o, k: string) => k === "measureText" ? (t: string) => ({ width: t.length * 6 }) : k === "fillText" ? (t: string, x: number) => out.push([t, fill, x]) : () => {} }); paintLanes(c as never, W, 120, s, (p) => W - 300 + (p - dates.length + 1) * 10); return out; };
  it("% cổ tức: từ 5% chữ trắng, dưới 5% chữ xám, thiếu giá thì chỉ ghi đồng; đợt đã qua không ghi", () => {
    const m = make(), tag = (price: number | null) => draw(lanes(m, { price })).find(([t]) => t.startsWith("GDKHQ"))!;
    expect(tag(39000).slice(0, 2)).toEqual(["GDKHQ 05/01 · 2.000 đ · 5,1%", "#f2f5f7"]); expect(tag(50000).slice(0, 2)).toEqual(["GDKHQ 05/01 · 2.000 đ · 4,0%", "#9aa5ae"]); expect(tag(null)[0]).toBe("GDKHQ 05/01 · 2.000 đ");
    expect(lanes(make([ev({ ex: "2026-12-15" })]), { price: 39000 }).rights[0].label).toBe("GDKHQ 15/12 · 2.000 đ");
  });
  it("kèm phần khác: không làm xám; điện thoại ghi đúng quyền mua hay cổ phiếu", () => {
    const l = (cat: string, refine = true) => lanes(make([ev(), ev({ cat: cat as never, cash: null, ratio: 20 })], { refine }), { price: 50000 }, true).rights[0];
    expect(l("RIGHTS")).toMatchObject({ label: "05/01 · 2.000 đ · 4,0% + quyền mua" }); expect(l("RIGHTS").dim).toBeUndefined(); expect(l("BONUS").label).toBe("05/01 · 2.000 đ · 4,0% + cổ phiếu"); expect(l("RIGHTS", false).label).toBe("05/01 · 2.000 đ + cổ phiếu");
  });
  it("hai đợt gần nhau: đợt đầu hết hạn mua thì nhãn thuộc đợt sau", () => {
    const two = [ev({ ex: "2026-12-30" }), ev({ ex: "2027-01-12" })]; expect(lanes(make(two)).v2!.okLabel).toBe("còn kịp tới 07/01"); expect(lanes(make(two, { refine: false })).v2!.okLabel).toBe("còn kịp tới 25/12");
    expect(lanes(make([two[0]])).v2!.okLabel).toBe("");
  });
  it("Mốc: hạn mua cuối chỉ khi chưa có hàng và chưa qua; KSV tạm ngừng 24–25/12 thì hạn là 23/12", () => {
    const m = make(), t = (x = m, entry = true) => upcoming(x, [], { entry, price: 39000 }).map((u) => `${u.title} | ${u.sub}`);
    expect(t()[0]).toBe("Phiên cuối mua còn kịp bán 30/12 | còn 2 phiên · trước GDKHQ 05/01"); expect(t().join()).toContain("5,1% giá đóng cửa, trước thuế"); expect(t(m, false).join()).not.toContain("kịp bán"); expect(t(make(undefined, { today: "2026-12-31" })).join()).not.toContain("kịp bán");
    const ksv = (today: string) => make([ev({ ex: "2026-12-30" }), ev({ type: "suspend", cat: "HALT", ex: null, date: "2026-12-24", end: "2026-12-25", cash: null, pay: null }), ev({ cat: "LISTING", ex: null, date: "2026-12-28", cash: null, pay: null })], { today }); expect(t(ksv("2026-12-22")).join()).toContain("còn kịp bán 23/12"); expect(t(ksv("2026-12-28")).join()).not.toContain("kịp bán");
  });
  it("lịch quá hạn nạp: chữ xám ở thanh một, cả màn hẹp", () => { const s = lanes(make(), { stale: true }); for (const W of [840, 380]) expect(draw(s, W).some(([t, c]) => t === "Lịch quyền có thể chưa mới" && c === "#9aa5ae")).toBe(true); expect(draw(lanes(make())).map((x) => x[0]).join()).not.toContain("chưa mới"); });
  it("mức sai cũ vẽ mờ, ghi rõ là cũ", () => { const t: string[] = [], ink: string[] = []; const c = new Proxy({} as Record<string, unknown>, { set: (_o, k, v) => { if (k === "strokeStyle") ink.push(String(v)); return true; }, get: (_o, k: string) => k === "measureText" ? (s: string) => ({ width: s.length * 6 }) : k === "fillText" ? (s: string) => t.push(s) : () => {} }); paintStop(c as never, 800, 300, { from: 1, v: 34000, old: true }, () => 10, () => 100); expect(t).toEqual(["mức sai cũ 34.000"]); expect(ink).not.toContain("#fb7185"); });
  it("tắt cờ: giá, lịch quá hạn không đổi hình", () => { const m = make(undefined, { refine: false }); expect(lanes(m, { price: 39000, stale: true })).toEqual(lanes(m)); expect(upcoming(m, [], { entry: true, price: 39000 })).toEqual(upcoming(m)); expect("fix" in m).toBe(false); });
});
