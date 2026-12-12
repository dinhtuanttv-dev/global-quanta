// Đối chiếu bản TS với bảng công bố CongBo_Cong0_v0.4.xlsx (đã xuất JSON) — dung sai TOL_TEST.
import { describe, expect, it } from "vitest";
import { CAU_HINH_V04 } from "../config";
import { buildFrames } from "../indicators";
import { granville04, granvilleConditions } from "../granville04";
import { agreeLabel, agreeSeries, AGREE_SHORT } from "../mtfAgree";
import { AGREE_VI } from "../labels";
import { FX, fxBars } from "./fixture";
import type { FrameSeries, Signal, Trend } from "../types";

const TOL = CAU_HINH_V04.TOL_TEST;
const near = (a: number, b: number | null) => (b === null ? !Number.isFinite(a) : Math.abs(a - b) <= TOL * Math.max(1, Math.abs(b)));
const tr = (x: Trend | null) => x;

function checkFrame(s: FrameSeries, rows: { ma: number | null; atr: number | null; slope: number | null; trend: string | null; dev: number | null }[]) {
  expect(s.bars.length).toBe(rows.length);
  const bad: string[] = [];
  rows.forEach((r, i) => {
    if (!near(s.ma[i], r.ma)) bad.push(`ma@${i}`);
    if (!near(s.atr[i], r.atr)) bad.push(`atr@${i}`);
    if (!near(s.slope[i], r.slope)) bad.push(`slope@${i}`);
    if (!near(s.dev[i], r.dev)) bad.push(`dev@${i}`);
    if (tr(s.trend[i]) !== r.trend) bad.push(`trend@${i}`);
  });
  expect(bad.slice(0, 10)).toEqual([]);
}

describe("Cổng 0 v0.4 · đối chiếu bảng công bố", () => {
  const bars = fxBars();
  const f = buildFrames(bars, CAU_HINH_V04);

  it("sổ tham số khớp sheet CauHinh (31 khóa)", () => {
    const keys = Object.keys(FX.cauHinh);
    expect(keys.length).toBe(31);
    for (const k of keys) expect((CAU_HINH_V04 as unknown as Record<string, unknown>)[k]).toEqual(FX.cauHinh[k]);
  });

  it("chỉ báo D1 / W1 / MN khớp Chuan_D1, Chuan_W1, Chuan_MN", () => {
    checkFrame(f.d1, FX.d1);
    checkFrame(f.w1, FX.w1);
    checkFrame(f.mn, FX.mn);
  });

  it("Granville v0.4: nhãn cuối và sự kiện khớp 560/560 phiên", () => {
    const g = granville04(f.d1, CAU_HINH_V04);
    const lab = g.label.map((x) => (x === "XUNG_DOT" ? "XUNG ĐỘT" : x));
    const mis: number[] = [];
    FX.d1.forEach((r, t) => { if ((lab[t] ?? null) !== r.label || (g.event[t] ?? null) !== r.event) mis.push(t); });
    expect(mis).toEqual([]);
    // tín hiệu thô
    FX.d1.forEach((r, t) => { for (const k of Object.keys(r.raw)) expect([t, k, g.thoa[t].includes(k as Signal) ? 1 : 0]).toEqual([t, k, r.raw[k]]); });
  });

  it("32 vectơ kiểm thử: dương tính đủ điều kiện, âm tính gần đúng thiếu đúng 1 điều kiện", () => {
    for (const v of FX.vectors) {
      const c = granvilleConditions(f.d1, v.t, CAU_HINH_V04)[v.signal as Signal];
      const fails = Object.entries(c).filter(([, ok]) => !ok).map(([k]) => k);
      if (v.expected === 1) expect(fails, `${v.signal}@${v.t}`).toEqual([]);
      else expect(fails, `${v.signal}@${v.t}`).toEqual([v.missing]);
    }
  });

  it("3 vectơ COOLDOWN: M3 thô nhưng không thành sự kiện", () => {
    const g = granville04(f.d1, CAU_HINH_V04);
    for (const v of FX.cooldown) { expect(g.buy[v.t]).toBe(v.signal); expect(g.event[v.t]).toBeNull(); }
  });

  it("DaKhung_D1: hướng ba khung, chỉ số kỳ đã đóng và nhãn khớp 560/560", () => {
    const rows = agreeSeries(f);
    const mis: number[] = [];
    FX.daKhung.forEach((r, t) => {
      const a = rows[t];
      if (a.d !== r.d || a.w !== r.w || a.m !== r.m || AGREE_VI[a.code] !== r.label) mis.push(t);
      // bảng tính đánh số kỳ từ 1 (kết quả MATCH), mã TS đánh từ 0
      if (r.wIdx !== null && a.wIdx + 1 !== r.wIdx) mis.push(t);
      if (r.mIdx !== null && a.mIdx + 1 !== r.mIdx) mis.push(t);
    });
    expect(mis.slice(0, 10)).toEqual([]);
  });

  it("BangDongThuan: 27 tổ hợp khớp nhãn và mã", () => {
    expect(FX.bangDongThuan.length).toBe(27);
    for (const r of FX.bangDongThuan) {
      const c = agreeLabel(r.m as Trend, r.w as Trend, r.d as Trend);
      expect(AGREE_VI[c]).toBe(r.label);
      expect(AGREE_SHORT[c]).toBe(r.code);
    }
  });
});

describe("Cổng 0 v0.4 · bảng công bố: không có hai tín hiệu cùng chiều", () => {
  it("Chuan_D1 560 phiên: mỗi phiên tối đa một tín hiệu mua và một tín hiệu bán thỏa (v0.3 có 14 phiên trùng)", () => {
    const g = granville04(buildFrames(fxBars(), CAU_HINH_V04).d1, CAU_HINH_V04, fxBars().map(() => false));
    expect(g.thoa.length).toBe(560);
    expect(g.thoa.filter((xs) => xs.filter((x) => x.startsWith("M")).length > 1 || xs.filter((x) => x.startsWith("B")).length > 1).length).toBe(0);
  });
});
