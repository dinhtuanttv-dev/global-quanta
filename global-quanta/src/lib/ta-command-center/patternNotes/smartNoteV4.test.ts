// T-237 V4 — chấm tiêu chí, ghim chờ, hình vẽ khi chưa phá vỡ, chiều tam giác.
import { describe, expect, it } from "vitest";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { patternFullSceneItems } from "../chart/patternFullScene";
import { patternWaves, type WaveInput } from "../patternWaves";
import { day, pattern } from "../patterns/fixtures";
import { hollowPoints, redrawOf } from "./noteFormat";
import { decidePin, pinOf, pinnedModel, sanitizePin } from "./notePins";
import { rankByShape, shapeScore } from "./shapeScore";

const model = (id: string, over: Partial<NoteModel> = {}): NoteModel => ({
  id, source: "patterns", sourceLabel: "P", template: "SYM_TRIANGLE", title: id, family: null, timeframe: "D", dir: "bull",
  status: "FORMING", statusLabel: "x", score: 1, window: { from: day(0), to: day(30) }, points: [], lines: [], zones: [], ratios: [],
  levels: [{ label: "p", kind: "pivot", price: 100 }, { label: "s", kind: "stop", price: 90 }, { label: "t", kind: "target", price: 120 }],
  checks: [{ label: "a", ok: true }, { label: "b", ok: false }, { label: "c", ok: null, info: true }], plan: null, evidence: null, ...over,
} as NoteModel);

describe("chấm điểm (T1)", () => {
  it("v4: chỉ tỷ lệ tiêu chí đạt, không cộng sẵn điểm mức giá / dữ liệu mới", () => {
    expect(shapeScore(model("m")).score).toBe(70);
    expect(shapeScore(model("m"), { v4: true }).score).toBe(50);
  });
  it("v4: mức giá sai chiều xếp sau dù tỷ lệ cao hơn", () => {
    const wrong = model("wrong", { checks: [{ label: "a", ok: true }], levels: [{ label: "p", kind: "pivot", price: 100 }, { label: "s", kind: "stop", price: 110 }, { label: "t", kind: "target", price: 120 }] });
    expect(rankByShape([wrong, model("ok")], { v4: true }).map((x) => x.m.id)).toEqual(["ok", "wrong"]);
  });
});

describe("ghim (N1, M3)", () => {
  const pin = pinOf(model("patterns:D:X:1"));
  const doc = (n: number, extra: NoteModel[] = []) => ({ models: extra, dataAsOf: day(40 + n), bars: { daily: Array.from({ length: 41 + n }, (_, i) => [day(i)] as const) } });
  it("vắng dưới 5 phiên thì chờ, đủ 5 phiên mới bỏ; không bật grace giữ như cũ", () => {
    expect(decidePin(pin, doc(0), "D", { grace: true })).toMatchObject({ kind: "missing", since: day(40), sessions: 0 });
    expect(decidePin({ ...pin, missingSince: day(40) }, doc(4), "D", { grace: true })).toMatchObject({ kind: "missing", sessions: 4 });
    expect(decidePin({ ...pin, missingSince: day(40) }, doc(5), "D", { grace: true })).toEqual({ kind: "gone" });
    expect(decidePin(pin, doc(0), "D")).toEqual({ kind: "gone" });
  });
  it("hai mô hình cùng khoá: theo ngày cuối lúc ghim, không theo thứ hạng", () => {
    const a = model("patterns:D:X:1", { window: { from: day(0), to: day(60) } });
    const b = model(`patterns:D:X:1:${day(30)}`);
    expect(pinnedModel(pin, [a, b])?.id).toBe(b.id);
  });
  it("lưu rồi đọc lại giữ ngày cuối", () => { expect(sanitizePin(pin)?.end).toBe(day(30)); });
});

describe("hình vẽ (N5) và mô tả (T10, T11)", () => {
  const dates = Array.from({ length: 60 }, (_, i) => day(i));
  const labels = (planLevels: boolean) => patternFullSceneItems(pattern({ targets: [120], plan: { stop: 99, entry: 104, target: 120, rr: 2 } as never }), dates, { planLevels })
    .flatMap((x) => ("label" in x && x.label ? [x.label.text] : []));
  it("chưa phá vỡ: có mức phá vỡ, dừng lỗ, mục tiêu ghi 'nếu phá vỡ'", () => {
    const t = labels(true).join("|");
    expect(t).toContain("Mức phá vỡ 104");
    expect(t).toContain("Dừng lỗ (nếu vào lệnh) 99");
    expect(t).toContain("(nếu phá vỡ)");
    expect(labels(false).join("|")).not.toContain("Mức phá vỡ");
  });
  it("điểm hụt vào trong nêm / tam giác được đếm", () => {
    const bars = dates.map((d) => [d, 100, 110, 90, 100] as const);
    const lines = [{ a: { date: day(0), price: 110 }, b: { date: day(50), price: 110 } }, { a: { date: day(0), price: 90 }, b: { date: day(50), price: 90 } }];
    expect(hollowPoints([{ label: "Đỉnh 1", date: day(5), price: 109 }, { label: "Đỉnh 2", date: day(20), price: 95 }], lines, bars)).toBe(1);
  });
  it("vẽ lại: cùng loại, cùng khung, chồng thời gian", () => {
    const e = [{ type: "SYM_TRIANGLE", timeframe: "D", endDate: day(10), failDate: day(12) }];
    expect(redrawOf(model("m"), e)).toBe(e[0]);
    expect(redrawOf(model("m", { window: { from: day(20), to: day(30) } }), e)).toBeNull();
  });
});

describe("chiều tam giác (T7)", () => {
  const tri = (prices: number[], dir: "bull" | "bear"): WaveInput => ({ type: "SYM_TRIANGLE", family: "triangle", dir, role: "continuation", timeframe: "D", points: prices.map((price, k) => ({ name: `${k}`, i: k * 5, date: day(k * 5), price })) });
  it("cách đếm bắt đầu giữa mẫu và ngược hướng Pring: ghi chưa xác định, không vẽ mục tiêu", () => {
    // 7 điểm: cửa sổ 6 điểm cuối bắt đầu ở điểm thứ hai, chặng A đi LÊN -> cú đẩy suy ra đi xuống, trong khi Pring xét lên.
    const w = patternWaves(tri([130, 80, 110, 86, 104, 90, 100], "bull"))!;
    expect(w).not.toBeNull();
    expect(w.conflict).toContain("chưa xác định");
    expect(w.target).toBeNull();
    expect(w.expectDir).toBe(1);
  });
});
