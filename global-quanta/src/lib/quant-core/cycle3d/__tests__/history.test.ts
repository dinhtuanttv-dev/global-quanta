// cycle3d · lịch sử trạng thái theo tuần cho bảng 3D: nhân quả (không vẽ lại), khớp ngày với quỹ đạo, sự kiện đầu đồng thuận, đỉnh đáy swing.
import { describe, it, expect } from "vitest";
import { cycle3dHistory, consensusEvents, consensusTone, swingPivots, EVENT_COOLDOWN_W, type WeekState } from "../history";
import { trajectory3d } from "../trajectory";
import { COOLDOWN_W } from "../validate/events";
import { synthBars } from "../../cong0/synthetic";
import { aggregate } from "../../mtf3/series";

describe("cycle3dHistory", () => {
  const bars = synthBars({ seed: 21, repeat: 2 });
  const h = cycle3dHistory(bars, { symbol: "S", weeks: 30 });
  it("mỗi tuần có trạng thái, ngày trùng ngày điểm quỹ đạo, tính ở phiên sau khi tuần đóng", () => {
    const tr = trajectory3d(bars, { weeks: 30 });
    expect(h.length).toBe(tr.points.length);
    expect(h.map((w) => w.date)).toEqual(tr.points.map((p) => p.date));
    for (const w of h) {
      expect(w.asOf > w.date).toBe(true);
      expect(Object.keys(w.votes)).not.toContain("elliott");
      expect(w.k).toBeLessThanOrEqual(w.n);
    }
  });
  it("không vẽ lại: cắt bớt dữ liệu thì các tuần cũ giữ nguyên phiếu và nhãn", () => {
    const cut = h[h.length - 8].asOf;
    const h2 = cycle3dHistory(bars.filter((b) => b.date.slice(0, 10) < cut), { symbol: "S", weeks: 30 });
    const m = new Map(h.map((w) => [w.date, w]));
    let n = 0;
    for (const w of h2) { const x = m.get(w.date); if (!x) continue; n++; expect(w.votes).toEqual(x.votes); expect(w.label).toBe(x.label); }
    expect(n).toBeGreaterThan(15);
  });
  it("chưa đủ 40 tuần đóng thì trả rỗng", () => {
    expect(cycle3dHistory(bars.slice(0, 150), { symbol: "S" })).toEqual([]);
  });
});

const wk = (label: string, majority: WeekState["majority"] = null): WeekState =>
  ({ date: "2026-01-02", asOf: "2026-01-05", votes: {}, label, majority, k: 3, n: 4, flags: [] }) as unknown as WeekState;

describe("consensusTone và consensusEvents", () => {
  it("màu: đồng thuận theo đa số, lệch ngược riêng, còn lại chưa rõ", () => {
    expect(consensusTone(wk("DONG_THUAN_3", "TANG"))).toBe("TANG");
    expect(consensusTone(wk("LECH_NGUOC"))).toBe("LECH");
    expect(consensusTone(wk("THIEU_TIN_HIEU"))).toBe("KHONG_RO");
    expect(consensusTone(undefined)).toBe("KHONG_RO");
  });
  it("chỉ tuần đầu tiên của mỗi đợt, cách lần trước cùng hướng hơn 4 tuần (cùng nhịp với bảng kiểm định)", () => {
    expect(EVENT_COOLDOWN_W).toBe(COOLDOWN_W);
    const T = wk("DONG_THUAN_3", "TANG"), G = wk("DONG_THUAN_4", "GIAM"), X = wk("THIEU_TIN_HIEU");
    const seq = [X, T, T, X, T, X, X, X, X, T, G, X, G];
    expect(consensusEvents(seq).map((e) => `${e.i}${e.t[0]}`)).toEqual(["1T", "9T", "10G"]);
  });
  it("tuần đầu cửa sổ đã có đồng thuận: không đánh dấu lần đầu (không biết tuần trước nằm ngoài cửa sổ)", () => {
    const T = wk("DONG_THUAN_3", "TANG"), X = wk("THIEU_TIN_HIEU");
    expect(consensusEvents([T, T, X, X, X, X, X, T]).map((e) => `${e.i}${e.t[0]}`)).toEqual(["7T"]);
  });
});

describe("swingPivots", () => {
  const P = (c: number[]) => c.map((v) => ({ close: v, high: v * 1.01, low: v * 0.99 }));
  it("đỉnh và đáy xen kẽ, mốc xác nhận nằm sau mốc cực trị", () => {
    const pv = swingPivots(P([100, 110, 130, 120, 100, 90, 95, 115, 125, 105]));
    expect(pv.map((p) => `${p.t}${p.i}`)).toEqual(["L0", "H2", "L5", "H8"]);
    for (const p of pv) expect(p.conf).toBeGreaterThan(p.i);
  });
  it("thiếu giá cao / thấp thì không vẽ", () => {
    expect(swingPivots([{ close: 1 }, { close: 2 }] as never)).toEqual([]);
  });
  it("quỹ đạo mang giá mở, cao, thấp của nến tuần", () => {
    const bars = synthBars({ seed: 3, repeat: 2 });
    const tr = trajectory3d(bars, { weeks: 10 }), w = aggregate(bars, "W");
    const p = tr.points[tr.points.length - 1], k = w.findIndex((x) => x.date.slice(0, 10) === p.date);
    expect([p.open, p.high, p.low, p.close]).toEqual([w[k].open, w[k].high, w[k].low, w[k].close]);
  });
});
