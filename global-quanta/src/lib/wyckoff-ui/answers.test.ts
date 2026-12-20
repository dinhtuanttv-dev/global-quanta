// T-098 — câu trả lời bảng Wyckoff: 6 câu, 3 chip, không từ khuyến nghị, kiểm định luôn "partial", đồng thuận đúng.
import { describe, expect, it } from "vitest";
import { buildWyckoffAnswers, distPct, v2Side, frameLine } from "./answers";
import type { WyckoffResult } from "../ta-command-center/detectors/wyckoffDetector";
import type { WyScreen, WyScreenFrame } from "../quant-core/wyckoffPro/screen";

const ev = (event: string, date: string, i: number, conf: number | null = i) => ({ event, date, index: i, label: event, confirmedIndex: conf, confirmedDate: conf === null ? null : date });
const v2 = (o: Partial<WyckoffResult> = {}): WyckoffResult => ({
  phase: "accumulation", confidenceScore: 50, rangeHigh: 120, rangeLow: 100, rangeStartDate: "2026-03-01", rangeEndDate: null,
  events: [ev("SC", "2026-03-01", 1), ev("AR", "2026-03-10", 5), ev("ST", "2026-04-01", 20), ev("Spring", "2026-05-02", 40, null)] as never, springDate: null, testDate: null, markupDate: null, declineDate: null,
  dataQuality: "ESTIMATED", engine: "v2", status: "active", wyckoffPhase: "C", asOf: "2026-12-18",
  checks: [{ label: "KL cạn ở Spring", ok: true }, { label: "Có Test", ok: false }, { label: "Chưa áp dụng", ok: null }] as never, ...o,
}) as WyckoffResult;
const fr = (o: Partial<WyScreenFrame> = {}): WyScreenFrame => ({ kind: "accumulation", side: "long", phase: "C", status: "active", start: "2026-03-01", end: null, support: 100, resistance: 120, last: { type: "Spring", date: "2026-05-02" }, match: { id: "acc-1", short: "Tích luỹ #1", matched: 4, total: 6, next: "SOS" } as never, ...o });
const scr = (o: Partial<WyScreen> = {}): WyScreen => ({ version: "wy-screen-1", engine: "1.0", asOf: "2026-12-18", D: fr(), W: fr({ phase: "B", match: null }), dw: "same", weeks: 200, ...o });

describe("T-098 · câu trả lời Wyckoff", () => {
  it("6 câu, mỗi câu có 3 trục chất lượng; kiểm định luôn 'partial' (không bao giờ 'ok')", () => {
    const a = buildWyckoffAnswers({ v2: v2(), alt: null, screen: scr(), close: 110, barCount: 750 });
    expect(a.map((x) => x.id)).toEqual(["position", "events", "levels", "consensus", "volume", "validation"]);
    for (const x of a) { expect(x.title.endsWith("?")).toBe(true); expect(["ok", "partial", "na"]).toContain(x.quality.data); }
    for (const x of a.slice(0, 5)) expect(x.quality.validation).toBe("partial");
    expect(a[5].quality.validation).toBe("partial");
  });
  it("không có từ khuyến nghị MUA/BÁN/TÍN HIỆU (ngoài câu phủ định) và không NaN/undefined", () => {
    for (const input of [{ v2: v2(), alt: null, screen: scr(), close: 110, barCount: 750 }, { v2: null, alt: null, screen: null, close: null, barCount: 0 }, { v2: v2({ status: "historical", phase: "undetermined" }), alt: null, screen: scr({ D: null }), close: 90, barCount: 100 }]) {
      const t = buildWyckoffAnswers(input).map((x) => `${x.text} ${x.details.join(" ")}`).join(" ");
      expect(t).not.toMatch(/\b(MUA|BÁN)\b/);
      expect(t).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
  it("vô hiệu theo phía: mua → dưới đáy range; bán → trên đỉnh range; chưa rõ → không đưa mức một chiều", () => {
    const L = buildWyckoffAnswers({ v2: v2(), alt: null, screen: null, close: 110, barCount: 750 })[2].text;
    expect(L).toMatch(/dưới 100/); expect(L).toMatch(/−9,1%/);
    const S = buildWyckoffAnswers({ v2: v2({ phase: "distribution" }), alt: null, screen: null, close: 110, barCount: 750 })[2].text;
    expect(S).toMatch(/trên 120/);
    const U = buildWyckoffAnswers({ v2: v2({ phase: "undetermined", status: "insufficient" }), alt: null, screen: null, close: 110, barCount: 750 })[2].text;
    expect(U).toMatch(/Chưa rõ phía/);
  });
  it("đồng thuận: cùng phía → đồng thuận; trái phía → KHÔNG đồng thuận; ít hơn 2 nguồn → chưa đủ", () => {
    const same = buildWyckoffAnswers({ v2: v2(), alt: null, screen: scr(), close: 110, barCount: 750 })[3].text;
    expect(same).toMatch(/đồng thuận phía mua \(3\/3/);
    const diff = buildWyckoffAnswers({ v2: v2({ phase: "distribution" }), alt: null, screen: scr(), close: 110, barCount: 750 })[3].text;
    expect(diff).toMatch(/KHÔNG đồng thuận/);
    const few = buildWyckoffAnswers({ v2: v2({ phase: "undetermined", status: "insufficient" }), alt: null, screen: scr({ D: null, W: null }), close: 110, barCount: 750 })[3].text;
    expect(few).toMatch(/chưa đủ nguồn/);
  });
  it("sự kiện chờ xác nhận được nêu; bước kế của sơ đồ được nêu; v2Side/distPct/frameLine", () => {
    const e = buildWyckoffAnswers({ v2: v2(), alt: null, screen: scr(), close: 110, barCount: 750 })[1].text;
    expect(e).toMatch(/Spring 02\/05\/2026 \(chờ xác nhận\)/); expect(e).toMatch(/Bước kế trong sơ đồ \(Ngày\): SOS/);
    expect(v2Side(v2())).toBe("long"); expect(v2Side(v2({ phase: "decline" }))).toBe("short"); expect(v2Side(v2({ status: "historical" }))).toBeNull(); expect(v2Side(null)).toBeNull();
    expect(distPct(121, 110)).toBe("+10,0%"); expect(distPct(1, 0)).toBe("—");
    expect(frameLine(null)).toBe("không có cấu trúc"); expect(frameLine(fr())).toMatch(/Tích luỹ · Phase C · gần mẫu Tích luỹ #1 4\/6/);
  });
  it("dữ liệu ngắn → trục Dữ liệu 'partial'; chưa có kết quả → 'na'", () => {
    expect(buildWyckoffAnswers({ v2: v2(), alt: null, screen: null, close: 110, barCount: 100 })[0].quality.data).toBe("partial");
    expect(buildWyckoffAnswers({ v2: null, alt: null, screen: null, close: null, barCount: 0 })[0].quality.data).toBe("na");
  });
});
