import { describe, expect, it } from 'vitest';
import {
  applyFlowMessage, fractionAt, minutesElapsedAt, replayPulse, samePulseView, stepPulse,
  type FlowMinute, type FlowSeries, type PulseBaseline, type PulseState,
} from './watchlistPulse';

// Phiên HOSE giả: TB20 = 1 triệu cổ phiếu, F(m) tuyến tính (KL đều cả phiên), ATR14 = 2% của 20.000 đồng.
const AVG = 1_000_000;
const CURVE = { exchange: 'HOSE', f: Array.from({ length: 52 }, (_, i) => Math.min(1, (i * 5) / 255)) };
const BASE: PulseBaseline = { avgVol20: AVG, atr14Pct: 2, exchange: 'HOSE', curve: CURVE };
const REF = 20_000;
const M = (h: number, m: number) => h * 60 + m;
const expectedMinuteVol = AVG / 255;

/** Dựng chuỗi dòng lệnh từ 9:16 tới `last` (bỏ nghỉ trưa); `gen(k)` cho giá đóng, hệ số KL và tỉ lệ mua của phút thứ k. */
function session(last: number, gen: (k: number, minute: number) => { close: number; volMult: number; buyShare: number }): FlowSeries {
  const minutes: FlowMinute[] = [];
  const ato = (15 / 255) * AVG;
  let cumVol = ato, pv = ato * REF, k = 0;
  for (let m = M(9, 16); m <= last; m++) {
    if (m >= M(11, 30) && m < M(13, 0)) continue;
    const g = gen(k++, m);
    const volume = Math.round(expectedMinuteVol * g.volMult);
    cumVol += volume;
    pv += g.close * volume;
    minutes.push({
      minute: m, buy: Math.round(volume * g.buyShare), sell: volume - Math.round(volume * g.buyShare), unknown: 0, volume,
      close: g.close, vwap: pv / cumVol, cumVolume: cumVol,
    });
  }
  return { date: '2026-12-16', through: last, source: 'BVC', coverage: 0, vwap: minutes[minutes.length - 1]?.vwap ?? null, minutes };
}

/** Chạy từng phút đã đóng như phiên thật, ghi lại trạng thái mỗi phút. */
function run(series: FlowSeries, { ceiling = null as number | null } = {}) {
  const out: PulseState[] = [];
  let st: PulseState | null = null;
  for (const m of series.minutes) {
    st = stepPulse(st, { minute: m.minute, series, baseline: BASE, refPrice: REF, ceiling });
    out.push(st);
  }
  return out;
}

describe('watchlistPulse: hàm thuần lực và độ bền', () => {
  it('F(m) và số phút giao dịch khớp Gateway: 9:15 = 15 phút, nghỉ trưa không tính, F cuối = 1', () => {
    expect(minutesElapsedAt('HOSE', M(9, 15))).toBe(15);
    expect(minutesElapsedAt('HOSE', M(12, 0))).toBe(150);
    expect(minutesElapsedAt('HOSE', M(14, 45))).toBe(255);
    expect(fractionAt(CURVE, 255)).toBe(1);
    expect(fractionAt(CURVE, 51)).toBeCloseTo(51 / 255, 6);
  });

  it('phiên bình thường: KL như thói quen, giá quanh P̄, mua bán cân bằng -> lực 0 suốt phiên', () => {
    const series = session(M(14, 29), (k) => ({ close: REF + (k % 2 ? 20 : -20), volMult: 1, buyShare: 0.5 }));
    const states = run(series);
    expect(states.length).toBeGreaterThan(200);
    expect(states.every((s) => s.force === 0 && s.durability === 0)).toBe(true);
  });

  it('xu hướng tăng đều với KL lớn: lên lực ≥ 1, đạt bền mức 2 sau khi giữ ≥ 20 phút', () => {
    const series = session(M(10, 30), (k) => ({ close: REF + 15 * k, volMult: 3.5, buyShare: 0.7 }));
    const states = run(series);
    const firstDurable = states.find((s) => s.durability === 2);
    expect(firstDurable).toBeDefined();
    expect(firstDurable!.direction).toBe('up');
    expect(firstDurable!.holdMinutes).toBeGreaterThanOrEqual(20);
    expect(firstDurable!.force).toBeGreaterThanOrEqual(1);
    // Chưa đủ 4 khung 5 phút thì chưa thể bền mức 2.
    expect(firstDurable!.minute).toBeGreaterThanOrEqual(M(9, 34));
    expect(firstDurable!.minute).toBeLessThanOrEqual(M(9, 45));
    expect(states.filter((s) => s.minute < M(9, 34)).every((s) => s.durability === 0)).toBe(true);
    expect(states[states.length - 1]!.force).toBe(3);
  });

  it('giá cắt P̄ liên tục dù KL lớn: độ bền không vượt mức 0', () => {
    const series = session(M(11, 29), (k) => ({ close: REF + (k % 2 ? 300 : -300), volMult: 4, buyShare: k % 2 ? 0.8 : 0.2 }));
    const states = run(series);
    expect(Math.max(...states.map((s) => s.durability))).toBe(0);
  });

  it('lực đổi nhiều nhất 1 lần mỗi phút; gọi lại cùng phút trả nguyên trạng thái; xuống mức cần 2 phút liên tiếp', () => {
    const series = session(M(10, 30), (k) => ({ close: REF + 15 * k, volMult: k < 40 ? 3.5 : 1.6, buyShare: k < 40 ? 0.7 : 0.55 }));
    let st: PulseState | null = null;
    let changes = 0, prevForce = 0;
    const byMinute: PulseState[] = [];
    for (const m of series.minutes) {
      for (let i = 0; i < 3; i++) {
        const next = stepPulse(st, { minute: m.minute, series, baseline: BASE, refPrice: REF });
        if (i > 0) expect(next).toBe(st);
        st = next;
      }
      if (st!.force !== prevForce) changes++;
      prevForce = st!.force;
      byMinute.push(st!);
    }
    expect(changes).toBeLessThanOrEqual(series.minutes.length);
    // Ở mỗi lần xuống mức, phút trước đó lực tính được cũng đã thấp hơn (giữ thêm 1 phút).
    for (let i = 1; i < byMinute.length; i++) {
      const a = byMinute[i - 1], b = byMinute[i];
      if (b.force < a.force && a.direction === b.direction) expect(a.belowCount).toBe(1);
    }
    expect(byMinute.some((s, i) => i > 0 && s.force < byMinute[i - 1].force)).toBe(true);
  });

  it('ở giá trần: lực giữ ở mức đang có và ghi trần', () => {
    const series = session(M(10, 20), (k) => ({ close: Math.min(REF + 30 * k, 21_400), volMult: 3.5, buyShare: k > 60 ? 1 : 0.7 }));
    const states = run(series, { ceiling: 21_400 });
    const atCeiling = states.filter((s) => s.limit === 'ceiling');
    expect(atCeiling.length).toBeGreaterThan(0);
    const before = states[states.indexOf(atCeiling[0]) - 1];
    expect(atCeiling.every((s) => s.force === before.force)).toBe(true);
  });

  it('thiếu số nền thì lực 0, không đoán', () => {
    const series = session(M(10, 30), (k) => ({ close: REF + 15 * k, volMult: 3.5, buyShare: 0.7 }));
    const st = replayPulse({ series, baseline: null, refPrice: REF, through: M(10, 30) });
    expect(st!.force).toBe(0);
    expect(st!.direction).toBe('up');
  });

  it('gộp tin flow: snapshot thay hẳn, delta nối phút mới, sang phiên khác thì thay', () => {
    const m = (minute: number): FlowMinute => ({ minute, buy: 1, sell: 1, unknown: 0, volume: 2, close: 1, vwap: 1, cumVolume: minute });
    const snap = applyFlowMessage(undefined, { symbol: 'FPT', date: 'd1', through: 600, mode: 'snapshot', source: 'BVC', coverage: 0, vwap: 1, minutes: [m(599), m(600)] });
    const delta = applyFlowMessage(snap, { symbol: 'FPT', date: 'd1', through: 601, mode: 'delta', source: 'BVC', coverage: 0, vwap: 1, minutes: [m(601)] });
    expect(delta.minutes.map((x) => x.minute)).toEqual([599, 600, 601]);
    const next = applyFlowMessage(delta, { symbol: 'FPT', date: 'd2', through: 556, mode: 'delta', source: 'BVC', coverage: 0, vwap: 1, minutes: [m(556)] });
    expect(next.minutes.map((x) => x.minute)).toEqual([556]);
    expect(samePulseView(null, null)).toBe(true);
  });
});
