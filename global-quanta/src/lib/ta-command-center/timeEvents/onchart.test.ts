// T-306 (cờ taTimeOnchart): câu trên chart, bảng màu mới, cảnh báo bán khi thiếu lịch sự kiện.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../cotuc/vn-trading-calendar";
import type { CorpEvent } from "../../events/calendar";
import { buildLanes, footOf, paintLanes, type LaneExtras } from "./lanes";
import { buildTimeEvents, readEntry, readLot, shift, type Lot, type SessionCalendar } from "./model";
import { fitSay, sayEntry, sayLot } from "./say";
import type { Issue } from "./shares";

const base = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2026-01-01", "2027-01-01"]), rules: new Set() } as never), cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: () => false };
const ev = (o: Partial<CorpEvent> = {}) => ({ id: "x", t: "IDC", cat: "CASH", type: "", title: "", disclosed: "2026-12-23", date: "2027-01-05", ex: "2027-01-05", record: null, pay: "2027-01-29", meeting: null, end: null, cash: 2000, ratio: null, ...o }) as CorpEvent;
const make = (events: CorpEvent[] | null = [ev()], o: { today?: string; corpError?: string } = {}) => buildTimeEvents({ ticker: "IDC", today: o.today ?? "2026-12-28", minute: 600, exchange: "HNX", events, corpError: o.corpError ?? null, kqkd: null, cal });
const m = make(), ask = (d: string, x = m) => sayEntry(x, d, readEntry(x, d)), lot: Lot = { buy: "2026-12-22", stop: 34000, setAt: "2026-12-22" }, low = { date: "2026-12-25", close: 33250 }, high = { date: "2026-12-25", close: 36000 };

describe("câu khi chưa có hàng", () => {
  it("30/12 còn kịp, 31/12 không kịp, từ GDKHQ trở đi thì không còn quyền", () => {
    expect(ask("2026-12-30")).toMatchObject({ tone: "ok", forms: ["Nếu mua 30/12: hàng về chiều 04/01, kịp bán trước GDKHQ 05/01", "Mua 30/12, về 04/01, kịp trước quyền", "30/12→04/01 · kịp trước quyền"] });
    expect(ask("2026-12-31")).toMatchObject({ tone: "late" }); expect(ask("2026-12-31").forms[0]).toContain("không kịp bán trước GDKHQ 05/01");
    expect(ask("2027-01-05").forms[0]).toContain("không còn quyền đợt này"); expect(ask("2027-01-06")).toMatchObject({ tone: "none" });
  });
  it("phiên đã qua nói là giả định; đang ghim thì nói rõ", () => { expect(ask("2026-12-22").forms[0]).toMatch(/^Nếu đã mua 22\/12/); expect(sayEntry(m, "2026-12-30", readEntry(m, "2026-12-30"), true).forms[0]).toMatch(/^Đang ghim\. /); });
  it("hai nguồn lệch thì không nói kịp hay không kịp", () => { const x = make([ev({ check: { level: "CONFLICT" } } as never)]); expect(ask("2026-12-29", x)).toMatchObject({ tone: "unknown" }); expect(ask("2026-12-29", x).forms.join()).not.toMatch(/kịp/); });
  it("tạm ngừng: đứng ngoài, có bản ngắn", () => { const x = { ...m, halts: [{ from: "2026-12-28", to: "2026-12-30" }] } as typeof m, s = ask("2026-12-28", x); expect(s.tone).toBe("sell"); expect(s.forms[s.forms.length - 1]).toBe("Đứng ngoài"); });
  it("thiếu lịch: nói thiếu gì, không đoán", () => expect(ask("2026-12-28", make(null, { corpError: "x" })).forms).toEqual(["Không tải được lịch sự kiện"]));
});

describe("câu khi đang giữ", () => {
  const hold = (x = m, last = low, l: Lot | null = lot, issues: Issue[] = []) => sayLot(x, l, l && readLot(x, l, last, true), issues);
  it("chưa nhập lô thì hỏi", () => expect(hold(m, low, null)).toMatchObject({ tone: "ask" }));
  it("đóng cửa dưới mức sai: cảnh báo, mọi độ dài đều giữ chữ 'dưới mức sai'", () => { const s = hold(); expect(s.tone).toBe("sell"); expect(s.forms[0]).toBe("Đóng cửa dưới mức sai 34.000 đ, bán được ngay. Phiên cuối còn quyền 04/01"); for (const f of s.forms) expect(f.toLowerCase()).toContain("dưới mức sai 34.000"); });
  it("hàng chưa về thì cảnh báo phải nói chưa bán được", () => expect(hold(m, { date: "2026-12-28", close: 33000 }, { ...lot, buy: "2026-12-28" }).forms[0]).toContain("chưa bán được, sớm nhất 30/12"));
  it("tới phiên cuối còn quyền: mốc cần quyết", () => expect(hold(make([ev()], { today: "2027-01-04" }), high)).toMatchObject({ tone: "late", forms: [expect.stringContaining("Phiên cuối còn quyền 04/01: bán, hoặc giữ để nhận"), expect.anything(), "Mốc cần quyết"] }));
  it("GDKHQ đã qua: mức sai cũ phải nhập lại, không báo bán", () => { const s = hold(make([ev()], { today: "2027-01-06" })); expect(s).toMatchObject({ tone: "late", forms: ["Cần nhập lại mức sai"] }); });
  it("quyền mua còn hạn chỉ nhắc lô có trước GDKHQ, và nói có điều kiện", () => {
    const i: Issue = { ex: "2026-12-03", cat: "RIGHTS", ratio: 50, disclosed: null, due: "2027-01-15", price: 10000, listing: "2027-03-22", basis: "ESTIMATED_MARKET", listed: false, late: false, skipLoss: 0.13 };
    expect(hold(m, high, { ...lot, buy: "2026-12-01" }, [i]).forms[0]).toBe("Hạn đăng ký quyền mua 15/01, nếu bạn còn giữ quyền"); expect(hold(m, high, lot, [i]).forms.join()).not.toContain("quyền mua"); expect(hold(m, high, { ...lot, buy: "2026-12-01" }, [{ ...i, due: "2026-12-25" }]).forms.join()).not.toContain("quyền mua");
  });
});

describe("thiếu lịch sự kiện không che cảnh báo giá", () => {
  const x = make(null, { corpError: "x" });
  it("trước đây mất cảnh báo; bật cờ thì cảnh báo kèm 'chưa kiểm được'", () => {
    expect(readLot(x, lot, low).chips[0].text).toBe("Thiếu dữ liệu"); const r = readLot(x, lot, low, true); expect(r.chips[0]).toEqual({ tone: "sell", text: "Dưới mức sai" }); expect(r.main).toContain("chưa kiểm được");
    expect(sayLot(x, lot, r)).toMatchObject({ tone: "sell", forms: [expect.stringContaining("chưa kiểm được ngày quyền"), expect.anything(), "Dưới mức sai 34.000"] });
  });
  it("giá trên mức sai hoặc lịch đang tải thì chưa báo", () => { expect(readLot(x, lot, high, true).chips[0].text).toBe("Thiếu dữ liệu"); expect(readLot(make(null), lot, low, true).chips[0].text).toBe("Thiếu dữ liệu"); });
});

it("chọn câu theo chỗ trống", () => { const s = { tone: "ok" as const, forms: ["dài nhất đây", "vừa vừa", "ngắn"] }, w = (t: string) => t.length; expect([fitSay(s, 99, w), fitSay(s, 8, w), fitSay(s, 1, w)]).toEqual(["dài nhất đây", "vừa vừa", "ngắn"]); });

describe("vẽ", () => {
  const dates: string[] = []; for (let d = "2026-10-15"; d <= "2026-12-28"; d = shift(cal, d, 1)) dates.push(d);
  const paint = (e: LaneExtras, H = 120, o: object = {}) => { const texts: [string, number][] = [], fills: string[] = []; let fill = ""; const ctx = new Proxy({} as Record<string, unknown>, { set: (_o, k, v) => { if (k === "fillStyle") fill = String(v); return true; }, get: (_o, k: string) => k === "measureText" ? (s: string) => ({ width: s.length * 6 }) : k === "fillText" ? (s: string, x: number) => texts.push([s, x]) : k === "fillRect" ? () => fills.push(fill) : () => {} });
    paintLanes(ctx as never, 840, H, buildLanes(m, dates, "D", { mode: "entry", sel: null, buy: null, compact: false, ...o }, e), (p) => 540 + (p - dates.length + 1) * 10); return { texts, names: texts.map((t) => t[0]), fills }; };
  it("tắt cờ: không có nhãn và màu mới", () => { const p = paint({}); expect(p.names).toContain("bán được từ 30/12"); expect(p.names.join()).not.toContain("còn kịp"); expect(p.fills).toContain("rgba(251,191,36,0.36)"); expect(p.fills).not.toContain("#7dd3fc"); });
  it("bật cờ: ghi hạn cuối còn kịp, ô kịp có gạch đáy, bỏ nhãn trùng với câu", () => { const p = paint({ v2: { clear: 0, stop: null } }); expect(p.names).toContain("còn kịp tới 30/12"); expect(p.names.join()).not.toContain("bán được từ"); expect(p.fills.filter((f) => f === "#7dd3fc")).toHaveLength(3); });
  it("nhãn ngày nhường chỗ cho câu", () => { const dm = /^\d\d\/\d\d$/, at = (clear: number) => Math.min(...paint({ v2: { clear, stop: null } }).texts.filter(([t]) => dm.test(t)).map(([, x]) => x)); expect(at(0)).toBeLessThan(650); expect(at(650)).toBeGreaterThan(660); });
  it("pane 92px của điện thoại vẫn đủ chỗ cho dải Mùa vụ và hàng ngày", () => { const season = [{ from: "2026-12-01", next: "2027-01-04", texts: ["T12"] }] as never; expect(footOf(92, 3, true)).toBe(26); expect(paint({ season, v2: { clear: 0, stop: null } }, 92).names).toContain("T12"); expect(footOf(60, 3, true)).toBe(0); });
  it("ngành yếu ghi chữ, không chỉ dựa vào màu", () => { const sector = { name: "Bất động sản", state: "avoid", asOf: "2026-12-25", zones: [] }; expect(paint({ sector, v2: { clear: 0, stop: null } }).names).toContain("Ngành Bất động sản: đà yếu"); expect(paint({ sector }).names).toContain("Ngành Bất động sản"); });
});
