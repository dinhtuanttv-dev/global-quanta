// Cuộc đua hai mốc, đồng hồ T+2, thủng khi hàng còn khoá (T-270).
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { trackLot } from "./birth";
import { exitClock, lockRisk, raceOf, RACE } from "./exit";
import { walk, weekdays } from "./testkit";

const DAYS = weekdays(400), bar = (k: number, o: number, h = o, l = o, c = o): Bar => ({ date: DAYS[k], open: o, high: h, low: l, close: c, volume: 1e6 });
/** Phá vỡ ở nến 0, mua 100 ở nến 1, sau đó phẳng; `at` đổi vài nến. */
const run = (n: number, at: Record<number, [number, number, number, number]> = {}) => Array.from({ length: n }, (_, k) => (at[k] ? bar(k, ...at[k]) : bar(k, 100)));

describe("cuộc đua hai mốc", () => {
  it("mốc nào tới trước, tính từ giá mở cửa phiên sau phá vỡ", () => {
    expect(raceOf(run(70, { 5: [100, 120, 100, 118], 6: [100, 100, 80, 80] }), 0)).toMatchObject({ state: "up", entry: 100, end: 5, bars: 5 });
    expect(raceOf(run(70, { 5: [100, 100, 92, 95], 6: [100, 130, 100, 130] }), 0)).toMatchObject({ state: "down", end: 5 });
    expect(raceOf(run(70, { 5: [100, 119.9, 92.1, 100] }), 0)).toMatchObject({ state: "none", end: RACE.bars, bars: 60 });
  });
  it("hàng còn khoá thì chưa tính: chạm ở phiên mua và phiên sau bị bỏ qua, từ T+2 mới xét", () => {
    expect(raceOf(run(70, { 1: [100, 125, 90, 100], 2: [100, 125, 90, 100] }), 0)).toMatchObject({ state: "none", hi: 0.25 });
    expect(raceOf(run(70, { 3: [100, 100, 90, 100] }), 0)).toMatchObject({ state: "down", end: 3 });
  });
  it("cùng phiên chạm cả hai: tính −8%; điểm cuối trên hình nằm ở mốc dù đóng cửa quay lại", () => {
    const r = raceOf(run(70, { 9: [100, 121, 91, 100] }), 0); expect(r.state).toBe("down"); expect(r.path[r.path.length - 1]).toBe(-0.08); expect(r.path).toHaveLength(10);
  });
  it("chưa có phiên sau, và đang đua; nến tới sau không đổi cuộc đua đã xong", () => {
    expect(raceOf(run(1), 0)).toMatchObject({ state: "wait", entry: null }); expect(raceOf(run(60), 0)).toMatchObject({ state: "live", bars: 59 }); expect(raceOf(run(61), 0).state).toBe("none");
    const all = walk(400, 11, 0.001, 0.03); let done = 0;
    for (let i = 0; i < 300; i += 7) { const r = raceOf(all, i); if (r.state === "live") continue; done++; expect(raceOf(all.slice(0, r.end + 1), i)).toEqual(r); }
    expect(done).toBeGreaterThan(30);
  });
});

describe("đồng hồ thoát lệnh", () => {
  it("thủng ngay phiên mua: chờ tới chiều T+2, tính giá đóng cửa", () => expect(exitClock(run(8, { 2: [100, 100, 90, 90], 4: [80, 85, 78, 84] }), 2, 92)).toMatchObject({ free: 4, hit: 2, locked: true, sell: 4, out: 84 }));
  it("thủng ở T+1: phiên bán được trùng T+2, vẫn tính giá đóng cửa", () => expect(exitClock(run(8, { 3: [100, 100, 90, 90], 4: [80, 85, 78, 84] }), 2, 92)).toMatchObject({ hit: 3, locked: true, sell: 4, out: 84 }));
  it("thủng từ T+2 trở đi: bán ở giá mở cửa phiên sau", () => expect(exitClock(run(8, { 4: [100, 100, 90, 90], 5: [88, 95, 88, 94] }), 2, 92)).toMatchObject({ hit: 4, locked: false, sell: 5, out: 88 }));
  it("chưa tới phiên bán được, chưa thủng, và mua phiên tới", () => {
    expect(exitClock(run(5, { 4: [100, 100, 90, 90] }), 2, 92)).toMatchObject({ hit: 4, sell: 5, out: null });
    expect(exitClock(run(5), 2, 92)).toMatchObject({ hit: null, sell: null, out: null, stops: [92, 92, 92] }); expect(exitClock(run(5), 5, 92)).toMatchObject({ free: 7, hit: null, stops: [] });
  });
  it("mức bán và phiên thủng khớp trackLot, kể cả khi mức được nâng dần", () => {
    const all = walk(400, 5, 0.0004, 0.025), close = all.map((b) => b.close), plan = all.map((_, k) => (k < 20 || k % 5 === 0 ? null : Math.min(...close.slice(k - 20, k)))); let hit = 0;
    for (let from = 30; from < 390; from += 11) {
      const stop0 = all[from].open * 0.9, c = exitClock(all, from, stop0, plan), t = trackLot({ id: "a", qty: 100, price: 1, bought: all[from].date, plan: "stop", stop0, basis: "2099-01-01" }, all.map((b) => b.date), close, plan);
      expect(c.hit).toBe(t.failed?.index ?? null); if (t.failed) { hit++; expect(c.stops[c.stops.length - 1]).toBe(t.stop); }
      expect(c.stops.every((s, k) => !k || s >= c.stops[k - 1])).toBe(true);
    }
    expect(hit).toBeGreaterThan(10);
  });
});

it("thủng khi hàng còn khoá: khớp cách đếm từng lần mua bằng đồng hồ", () => {
  const all = walk(400, 3, 0, 0.03), ref = all.map((b, k) => (k % 3 ? b.close * 0.97 : null)), r = lockRisk(all, [5, 8], ref, (p) => p)!, ks = Array.from({ length: 250 }, (_, k) => 398 - 250 + k);
  const count = (stop: (t: number) => number) => ks.filter((t) => exitClock(all, t, stop(t)).locked).length;
  expect(r.pct.map((x) => x.hits)).toEqual([count((t) => all[t].open * 0.95), count((t) => all[t].open * 0.92)]); expect(r.pct[0].hits).toBeGreaterThan(r.pct[1].hits);
  const ok = ks.filter((t) => ref[t - 1] != null && ref[t - 1]! < all[t].open); expect(r.ref).toEqual({ n: ok.length, hits: ok.filter((t) => exitClock(all, t, ref[t - 1]!).locked).length }); expect(r.ref.hits).toBeGreaterThan(0);
  expect(r.worst).toBeLessThanOrEqual(r.bad); expect(lockRisk(all.slice(0, 252), [5], ref, (p) => p)).toBeNull(); expect(lockRisk(all.slice(0, 253), [5], ref, (p) => p)!.n).toBe(250);
});
