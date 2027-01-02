import { describe, expect, it } from "vitest";
import type { OhlcvBar } from "../types";
import { computeVolumeSmart } from "./compute";
import { volumeStatusLine } from "./statusLine";
import { labelledBox, retestLevel, vsPeak } from "./VolumeSmartPrimitive";
import { parseVolumeContext } from "../../../hooks/useVolumeContext";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const date = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const bar = (i: number, p: Partial<OhlcvBar> = {}): OhlcvBar => ({ date: date(i), open: 100, high: 101, low: 99, close: 100, volume: 1000 * Math.exp(i % 2 ? 0.1 : -0.1), ...p });
const base = (n: number) => Array.from({ length: n }, (_, i) => bar(i));

describe("nến đang chạy", () => {
  const bars = [...base(80), bar(80, { volume: 100 })];
  it("không gắn cạn khi chưa đóng", () => {
    expect(computeVolumeSmart(bars).bars[80].dry).toBe(true);
    expect(computeVolumeSmart(bars, undefined, { forming: true }).bars[80].dry).toBe(false);
  });

  // đỉnh swing tại nến 60, chạm lại tại nến cuối
  const swing = base(80).map((b, i) => (i === 60 ? { ...b, high: 110 } : b));
  it("thử lại đỉnh chỉ tính trên nến đã đóng", () => {
    const touched = [...swing, bar(80, { high: 109.5, low: 108 })];
    expect(computeVolumeSmart(touched).retest).toMatchObject({ anchor: 60, at: 80, side: "HIGH" });
    expect(computeVolumeSmart(touched, undefined, { forming: true }).retest).toBeNull();
    expect(computeVolumeSmart(touched).status.text).toContain("mức đột biến bằng");
  });
  it("nhảy giá qua hẳn vùng mốc thì không phải thử lại", () => {
    const gapped = [...swing, bar(80, { open: 120, high: 122, low: 119, close: 121 })];
    expect(computeVolumeSmart(gapped).retest).toBeNull();
  });
});

describe("dòng trạng thái", () => {
  const bars = [...base(80), bar(80, { volume: 5000 })];
  const ctx = { days: [{ date: date(80), dealRatio: 0.5, locked: null, marketVolume: null }], pace: { date: date(80), ratio: 1.8, median: 900, traded: 1620, asOfTime: "10:30", sessions: 20 } };
  const r = computeVolumeSmart(bars, ctx);
  it("nến cuối: câu kết luận, hệ số, thoả thuận, nhịp cùng giờ", () => {
    const line = volumeStatusLine(r, 80)!;
    expect(line.startsWith(r.status.text)).toBe(true);
    expect(line).toContain("×5,0 mức thường");
    expect(line).toContain("thoả thuận thêm 50%");
    expect(line).toContain("tới 10:30: ×1,8 cùng giờ");
  });
  it("nến cũ: chỉ số đo; nến chưa có nền: không chữ", () => {
    expect(volumeStatusLine(r, 70)).toMatch(/^×\d,\d mức thường$/);
    expect(volumeStatusLine(r, 5)).toBeNull();
    expect(volumeStatusLine(r, 999)).toBeNull();
  });
  it("không có chữ mua / bán", () => {
    for (let i = 0; i < r.bars.length; i++) expect(volumeStatusLine(r, i) ?? "").not.toMatch(/\b(mua|bán)\b/i);
  });
});

describe("đọc dữ liệu Gateway và cờ", () => {
  it("bỏ dòng sai, giá trị sai thành trống", () => {
    const c = parseVolumeContext({ days: [{ date: "2024-01-02", dealRatio: -1, locked: "X", marketVolume: 0 }, { date: "sai" }, null], pace: { date: "2024-01-02", ratio: 0 } });
    expect(c).toEqual({ days: [{ date: "2024-01-02", dealRatio: 0, locked: null, marketVolume: null }], pace: null });
    expect(() => parseVolumeContext({})).toThrow();
  });
  it("cờ chỉ bật khi Gateway báo đúng true", () => {
    expect(parseMarketFeatures({}).taVolumeSmart).toBe(false);
    expect(parseMarketFeatures({ taVolumeSmart: "1" }).taVolumeSmart).toBe(false);
    expect(parseMarketFeatures({ taVolumeSmart: true }).taVolumeSmart).toBe(true);
  });
});

describe("sau rà soát Antigravity", () => {
  it("nến khoá: không ghi hệ số so với mức thường", () => {
    const r = computeVolumeSmart(base(81), { days: [{ date: date(80), dealRatio: 0, locked: "CEIL", marketVolume: null }], pace: null });
    expect(volumeStatusLine(r, 80)).toBe("Phiên khoá trần: không đọc khối lượng");
  });
  it("hộp được ghi chữ là hộp còn mở gần nhất; thang đo tính cả mức thử lại", () => {
    const box = (to: number, state: "OPEN" | "EXPIRED") => ({ kind: "STALL" as const, from: to - 1, to, lo: 1, hi: 2, state, endedAt: null });
    expect(labelledBox([box(10, "OPEN"), box(20, "EXPIRED")])?.to).toBe(10);
    expect(labelledBox([box(10, "EXPIRED")])?.to).toBe(10);
    const r = computeVolumeSmart(base(81));
    const forced = { ...r, retest: { anchor: 60, at: 80, side: "HIGH" as const, ratio: 0.2 }, bars: r.bars.map((b, i) => (i === 60 ? { ...b, volume: 5000 } : b)) };
    expect(retestLevel(forced)!).toBeGreaterThan(4000);
    expect(vsPeak(forced, 70, 80)).toBeCloseTo(retestLevel(forced)!, 6);
    expect(retestLevel(r)).toBeNull();
  });
});
