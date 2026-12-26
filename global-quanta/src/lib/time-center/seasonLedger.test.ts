// T-257: sổ kiểm mùa — chấm vùng trên năm không dùng để chọn, không nhìn trước, và không khen vùng ngẫu nhiên.
import { describe, expect, it } from "vitest";
import { bannedIn } from "../ta-command-center/brief/wording";
import { rng, yearCurves, currentCurve, slotOf } from "../ta-command-center/season/seasonPath";
import { buildTimeCenterInWorker, closeTimestamp, refreshTimeCenter, type TimeCenterInput } from "./index";
import { LEDGER, VERDICT_TEXT, buildSeasonLedger, estimateText, placeText, recordText, seasonAnswer, trackRecord, windowRate } from "./seasonLedger";

type Bar = { date: string; close: number };
/** Giá ngày làm việc; `drift(năm, ô)` = lợi suất ln thêm mỗi phiên. */
const make = (from: number, to: string, drift: (y: number, s: number) => number, seed = 5, vol = 0.004): Bar[] => {
  const r = rng(seed), out: Bar[] = []; let p = 100;
  for (let t = Date.UTC(from, 0, 1); t <= Date.parse(`${to}T00:00:00Z`); t += 864e5) { const d = new Date(t), date = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 === 0) continue; p *= Math.exp(drift(d.getUTCFullYear(), slotOf(date)) + (r() - 0.5) * vol); out.push({ date, close: p }); }
  return out;
};
const inMay = (s: number) => s > 125 && s <= 160;
/** Tháng 5 tăng ở các năm trong `up`, giảm ở các năm khác; ngoài ra nhiễu. */
const may = (up: (y: number) => boolean) => (y: number, s: number) => (inMay(s) ? (up(y) ? 0.006 : -0.006) : 0);
const full = (h: Bar[]) => h.map((b) => ({ ...b, open: b.close, high: b.close, low: b.close, volume: 1000 }));
const ledger = (h: Bar[], today = "2026-12-26") => buildSeasonLedger({ closedDaily: full(h), today, dataThrough: h[h.length - 1].date });
const mayZone = (l: ReturnType<typeof ledger>) => l.zones.find((z) => z.dir === 1 && z.from <= 140 && z.to >= 150)!;

describe("chấm một vùng", () => {
  const h = make(2013, "2026-12-25", may((y) => y >= 2021 && y <= 2025)), l = ledger(h), z = mayZone(l);
  it("vùng đẹp 5/5 trong mẫu nhưng ngược chiều ở mọi năm khác: 0/8, không khen", () => {
    expect(l.picked).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(z.agree).toBe(5);
    expect(z.years.filter((y) => y.role === "pick")).toHaveLength(5);
    expect(z.years.filter((y) => y.role === "before").map((y) => y.year)).toEqual([2014, 2015, 2016, 2017, 2018, 2019, 2020]);
    expect(z.years.filter((y) => y.role === "after").map((y) => y.year)).toEqual([2026]);
    expect([z.hits, z.checks]).toEqual([0, 8]);
    expect(z.est!.mean).toBeLessThan(z.base);
    expect(z.verdict).toBe("below");
  });
  it("ước tính = (đúng + 10 × mức thường) / (số năm + 10); năm dùng để chọn không được tính", () => {
    expect(z.est!.mean).toBeCloseTo((z.hits + LEDGER.prior * z.base) / (z.checks + LEDGER.prior), 10);
    expect(z.est!.lo).toBeLessThan(z.est!.mean); expect(z.est!.hi).toBeGreaterThan(z.est!.mean);
  });
  it("vùng lặp lại thật ở mọi năm (tháng 5 tăng, tháng 9 giảm trả lại): 8/8 và hơn mức thường", () => {
    const y = mayZone(ledger(make(2013, "2026-12-25", (_, s) => (inMay(s) ? 0.006 : s > 245 && s <= 280 ? -0.006 : 0))));
    expect(Math.abs(y.base - 0.5)).toBeLessThan(0.1);
    expect([y.hits, y.checks, y.verdict]).toEqual([8, 8, "above"]);
  });
  it("năm nay chưa đi hết vùng thì chưa chấm; đi hết rồi mới có", () => {
    const mid = mayZone(ledger(h.filter((b) => b.date <= "2026-05-15"), "2026-05-15"));
    expect(mid.pending).toBe(true); expect(mid.years.some((y) => y.role === "after")).toBe(false); expect(mid.checks).toBe(7);
    expect(z.pending).toBe(false);
  });
  it("giá năm nay không đổi được vùng và các năm trước", () => {
    const other = ledger(h.map((b) => (b.date >= "2026-01-01" ? { ...b, close: b.close * (b.date > "2026-05-20" ? 3 : 1) } : b)));
    expect(other.zones.map((v) => [v.from, v.to, v.dir])).toEqual(l.zones.map((v) => [v.from, v.to, v.dir]));
    expect(mayZone(other).years.filter((y) => y.role !== "after")).toEqual(z.years.filter((y) => y.role !== "after"));
  });
  it("mã mới: không có năm kiểm lại thì không đưa ước tính; dưới 4 năm thì không có vùng", () => {
    const young = ledger(make(2020, "2026-04-01", may(() => true)), "2026-04-02"), y = mayZone(young);
    expect([y.checks, y.est, y.verdict]).toEqual([0, null, "none"]); expect(estimateText(y.est, y.base)).toMatch(/^Mức thường \d+%$/);
    const tiny = ledger(make(2023, "2026-12-25", may(() => true))); expect(tiny.zones).toEqual([]); expect(placeText(tiny)).toContain("Cần ít nhất 4 năm"); expect(tiny.spans).toEqual([]); expect(seasonAnswer(tiny, "ok").quality).toBe("na");
  });
});

describe("mức thường và cuốn chiếu", () => {
  it("mức thường đếm đoạn cùng độ dài, hai chiều cộng lại không quá 1, không đọc quá ngày cuối của năm nay", () => {
    const h = make(2013, "2026-03-31", () => 0.001, 5, 0), c = [...yearCurves(h, 2026).values()], now = currentCurve(h, 2026)!;
    expect(windowRate(c, 30, 1)).toBeGreaterThan(0.99); expect(windowRate(c, 30, -1)).toBe(0);
    expect(windowRate([now], 30, 1)).toBe(1); expect(windowRate([now], 200, 1)).toBe(0.5);
  });
  it("vùng của năm Y chỉ học từ các năm trước Y: đổi dữ liệu từ năm Y trở đi không đổi kết quả đã chấm trước đó", () => {
    const h = make(2013, "2026-12-25", may(() => true), 9), cut = trackRecord(yearCurves(h, 2024), null, 2024)!;
    const bent = h.map((b) => (b.date >= "2024-01-01" ? { ...b, close: b.close * 2 } : b));
    expect(trackRecord(yearCurves(bent, 2024), null, 2024)).toEqual(cut);
  });
  it("chuỗi ngẫu nhiên: cách khoá vùng này đúng gần bằng đoạn bất kỳ, và hầu hết vùng 'chưa khác mức thường'", () => {
    let hits = 0, n = 0, base = 0, zones = 0, same = 0;
    for (let k = 0; k < 60; k++) { const l = ledger(make(2013, "2026-12-25", () => 0, 100 + k, 0.06)); if (l.record) { hits += l.record.hits; n += l.record.n; base += l.record.base * l.record.n; } for (const z of l.zones) { zones++; if (z.verdict === "same") same++; } }
    expect(n).toBeGreaterThan(200); expect(Math.abs(hits / n - base / n)).toBeLessThan(0.1); expect(same / zones).toBeGreaterThan(0.85);
  });
});

describe("vị trí trong năm", () => {
  const h = make(2013, "2026-12-25", may(() => true)), on = (d: string) => ledger(h.filter((b) => b.date <= d), d), z = mayZone(on("2026-12-24")), only = (l: ReturnType<typeof ledger>) => l.place;
  it("trước vùng, trong vùng, sau vùng", () => {
    const first = on("2026-01-05"), i = first.zones.findIndex((v) => v.from === z.from);
    expect(i).toBeGreaterThan(-1);
    const inside = on("2026-05-20"); expect(only(inside)).toEqual({ when: "now", i: inside.zones.findIndex((v) => v.from === z.from), days: z.to - slotOf("2026-05-20") });
    expect(placeText(inside)).toMatch(/^Đang trong vùng tăng \d\d\/\d\d đến \d\d\/\d\d, còn \d+ ngày\.$/);
    expect(["next", "now"]).toContain(only(first).when);
  });
  it("cuối năm không hẹn trước vùng của năm sau, vì năm sau khoá lại bằng năm năm khác", () => {
    const end = on("2026-12-31"), late = end.zones.length ? end.zones[end.zones.length - 1].to : 0;
    if (late < slotOf("2026-12-31")) { expect(only(end)).toEqual({ when: "done" }); expect(placeText(end)).toContain("Vùng của năm 2027 được tính lại"); }
    expect(seasonAnswer(end, "ok").n).toBe(end.zones.reduce((a, v) => a + v.checks, 0));
  });
  it("tháng 5 nằm trong vùng thì được gọi tên để đối chiếu với thẻ tháng", () => { expect(z.months).toContain(5); });
});

describe("hỏi một khoảng tháng", () => {
  const h = make(2013, "2026-12-25", may((y) => y >= 2021)), l = ledger(h);
  it("tính từ giá cuối tháng trước tới giá cuối tháng sau, trên mọi năm trọn vẹn và năm nay nếu đã đi hết", () => {
    const s = l.spans.find((v) => v.from === 4 && v.to === 5)!, end = (ym: string) => h.filter((b) => b.date.startsWith(ym)).pop()!.close;
    const want = Array.from({ length: 13 }, (_, k) => 2014 + k).map((y) => end(`${y}-05`) / end(`${y}-03`) - 1);
    expect(s.n).toBe(13); expect(s.up).toBe(want.filter((x) => x > 0).length); expect(s.up + s.down).toBe(13);
    expect(s.mid / 100).toBeCloseTo([...want].sort((a, b) => a - b)[6], 9);
    expect(s.est.mean).toBeCloseTo((s.up + 10 * s.base) / 23, 9);
  });
  it("tháng 1 tính từ giá cuối năm trước; năm nay chưa hết tháng 12 thì chưa tính", () => {
    const end = (d: string) => h.filter((b) => b.date <= d).pop()!.close, jan = l.spans.find((v) => v.from === 1 && v.to === 1)!;
    expect(jan.up).toBe(Array.from({ length: 13 }, (_, k) => 2014 + k).filter((y) => end(`${y}-01-31`) > end(`${y - 1}-12-31`)).length);
    expect(l.spans.find((v) => v.from === 12)!.n).toBe(12);
  });
  it("57 khoảng, dài nhất 6 tháng, không vắt qua năm", () => { expect(l.spans).toHaveLength(57); expect(l.spans.every((v) => v.to >= v.from && v.to - v.from < 6 && v.to <= 12)).toBe(true); });
});

describe("ghép vào Trung tâm Thời gian", () => {
  const h = full(make(2013, "2026-12-24", may((y) => y >= 2021))), observedAt = closeTimestamp("2026-12-24");
  const input: TimeCenterInput = { ticker: "CEO", seriesTicker: "CEO", bars: h.slice(-500), longDaily: h, longProvenance: { ticker: "CEO", tf: "D" }, observedAt, priceBasis: "thử", exchange: "HNX", v2: true, calendar: { from: "2013-01-01", to: "2027-12-31", holidays: new Set<string>(), knownAt: observedAt, version: "thử" } };
  const off = buildTimeCenterInWorker(input), on = buildTimeCenterInWorker({ ...input, seasonCheck: true });
  it("cờ tắt: mô hình không có trường mới; cờ bật: chỉ thêm sổ và một câu trả lời, mọi phần khác giữ nguyên", () => {
    expect("seasonLedger" in off.v2!).toBe(false); expect(off.v2!.answers.some((a) => a.id === "season")).toBe(false);
    const { seasonLedger, answers, ...rest } = on.v2!, { answers: before, ...plain } = off.v2!;
    expect(rest).toEqual(plain); expect(answers.slice(0, -1)).toEqual(before); expect(answers[answers.length - 1].id).toBe("season");
    expect({ ...on, v2: null }).toEqual({ ...off, v2: null }); expect(on.convergence).toEqual(off.convergence);
    expect(seasonLedger!.spanYears[0]).toBe(2014);
  });
  it("dùng chuỗi dài đã đối chiếu của khối E; chuỗi dài không dùng được thì không tự bịa vùng", () => {
    expect(on.v2!.longHistory.used).toBe(true); expect(on.v2!.seasonLedger!.through).toBe("2026-12-24");
    const short = buildTimeCenterInWorker({ ...input, longDaily: undefined, longProvenance: undefined, seasonCheck: true }).v2!;
    expect(short.seasonLedger!.zones).toEqual([]); expect(short.answers[short.answers.length - 1].text).toContain("Cần ít nhất 4 năm");
  });
  it("làm mới trong ngày vẫn giữ sổ và đúng một câu mùa vụ", () => {
    const next = refreshTimeCenter(on, { observedAt: observedAt + 60_000 });
    expect(next.v2!.seasonLedger).toEqual(on.v2!.seasonLedger); expect(next.v2!.answers.filter((a) => a.id === "season")).toEqual(on.v2!.answers.filter((a) => a.id === "season"));
  });
});

describe("chữ", () => {
  it("cùng luật câu chữ với bảng Tổng quan, để hai bảng không nói khác nhau", () => {
    const l = ledger(make(2013, "2026-12-25", may((y) => y >= 2021)));
    expect(bannedIn([...Object.values(VERDICT_TEXT), placeText(l), recordText(l.record), recordText(null), seasonAnswer(l, "ok").text, ...l.zones.map((v) => estimateText(v.est, v.base))])).toEqual([]);
    expect(recordText(l.record)).toMatch(/đúng \d+\/\d+ vùng \(\d{4} đến \d{4}\)/);
  });
});
