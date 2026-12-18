import { describe, expect, it } from 'vitest';
import prereg0 from '../../docs/watchlist-pulse/prereg-wp-1.0.0.json';
import {
  assertPreregMatches, bootstrapDiff, bvcVsLr, evaluate, mulberry32, noise, observations, priceLimits, runReplay, splitSessions,
  type DailyBar, type MinuteBar, type Prereg, type SessionResult, type SymbolData,
} from './watchlistPulseBacktest';

// Dữ liệu giả: mã HOSE giá 20 nghìn đồng, KL ngày 1 triệu, nến ngày dao động ±1% (ATR14 ≈ 2%).
// Nến phút chia đều KL ngày theo 255 phút giao dịch (ATO 9:15 và ATC 14:45 mỗi nến 15 phần).
const PREREG = prereg0 as unknown as Prereg;
/** Bản nhỏ của tệp đăng ký trước cho test: cùng ngưỡng lực/độ bền, ít phiên hơn. */
const SMALL: Prereg = {
  ...PREREG,
  data: { ...PREREG.data, sessions: 12, devSessions: 6, testSessions: 6, valueWindow: 5, curveSessions: 5 },
  verdict: { ...PREREG.verdict, bootstrap: { ...PREREG.verdict.bootstrap, resamples: 300 }, minObservationsD2: 20, minSessionsWithD2: 3 },
};

const pad = (n: number) => String(n).padStart(2, '0');
const dateAt = (i: number) => { const d = new Date(Date.UTC(2026, 0, 1) + i * 86400000); return d.toISOString().slice(0, 10); };
const BASE_VOL = 1_000_000;
const PER_MIN = BASE_VOL / 255;

type Kind = 'flat' | 'trend' | 'spike' | 'walk';
let seg = { left: 0, dir: 1 };
const chop = (rnd: () => number) => {
  if (seg.left <= 0) seg = { left: 4 + Math.floor(rnd() * 9), dir: rnd() < 0.5 ? -1 : 1 };
  seg.left--;
  return seg.dir * 0.06;
};
/** Giá đóng phút thứ k (bắt đầu 9:16) theo kiểu phiên; s = hướng. */
function path(kind: Kind, k: number, s: number, rnd: () => number, prev: number, ref: number) {
  if (kind === 'trend') return k < 70 ? ref + s * 0.012 * k : ref + s * 0.84 + (rnd() - 0.5) * 0.02;
  // Giằng co: KL lớn, giá chạy từng đoạn 4–12 phút theo hướng ngẫu nhiên, có lực nhưng không giữ được.
  if (kind === 'spike') return Math.max(ref - 0.8, Math.min(ref + 0.8, prev + chop(rnd)));
  if (kind === 'walk') return Math.max(ref * 0.95, Math.min(ref * 1.05, prev + (rnd() - 0.5) * 0.06));
  return ref + (k % 2 ? 0.01 : -0.01);
}

function minuteBars(date: string, ref: number, kind: Kind, s: number, rnd: () => number): MinuteBar[] {
  const out: MinuteBar[] = [];
  const at = (m: number) => `${date}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00+07:00`;
  out.push({ date: at(555), open: ref, high: ref, low: ref, close: ref, volume: PER_MIN * 15 });
  let prev = ref, k = 0;
  for (let m = 556; m < 870; m++) {
    if (m >= 690 && m < 780) continue;
    const c = Math.round(path(kind, k, s, rnd, prev, ref) * 100) / 100;
    const hot = (kind === 'trend' && k < 90) || kind === 'spike';
    const vol = PER_MIN * (hot ? 3.5 : kind === 'walk' ? 0.6 + rnd() * 1.6 : 1);
    out.push({ date: at(m), open: prev, high: Math.max(prev, c), low: Math.min(prev, c), close: c, volume: Math.round(vol) });
    prev = c; k++;
  }
  // ATC khớp lại ở giá tham chiếu để phiên sau mở cùng cơ sở giá (dữ liệu giả, mỗi phiên quanh 20).
  out.push({ date: at(885), open: prev, high: Math.max(prev, ref), low: Math.min(prev, ref), close: ref, volume: PER_MIN * 15 });
  return out;
}

/** `pre` phiên chỉ có nến ngày, rồi `n` phiên có nến phút; `kindOf(i, sym)` chọn kiểu phiên. */
function dataset({ symbols = 4, pre = 25, n = 20, kindOf, seed = 7 }: { symbols?: number; pre?: number; n?: number; kindOf: (i: number, j: number) => Kind; seed?: number }): SymbolData[] {
  const rnd = mulberry32(seed);
  seg = { left: 0, dir: 1 };
  return Array.from({ length: symbols }, (_, j) => {
    const daily: DailyBar[] = [], minutes: MinuteBar[] = [];
    let close = 20;
    for (let i = 0; i < pre + n; i++) {
      const date = dateAt(i);
      if (i >= pre) {
        const kind = i - pre < 5 ? 'flat' : kindOf(i - pre, j);
        const bars = minuteBars(date, close, kind, (i + j) % 2 ? 1 : -1, rnd);
        minutes.push(...bars);
        // Nến ngày giữ KL và biên độ như thường để TB20/ATR14 không trôi theo các phiên giả (mỗi phiên đóng lại ở 20).
        daily.push({ date, open: close, high: close * 1.01, low: close * 0.99, close, volume: BASE_VOL });
      } else {
        daily.push({ date, open: close, high: close * 1.01, low: close * 0.99, close, volume: BASE_VOL });
      }
    }
    return { symbol: `S${j}`, exchange: 'HOSE', daily, minutes };
  });
}

describe('watchlistPulseBacktest: backtest C6', () => {
  it('ngưỡng trong code trùng tệp đăng ký trước; sửa một ngưỡng thì bộ chạy từ chối', () => {
    expect(() => assertPreregMatches(PREREG)).not.toThrow();
    const changed = { ...PREREG, pulse: { ...PREREG.pulse, rvol: [1.4, 2, 3] } };
    expect(() => assertPreregMatches(changed)).toThrow(/rvol/);
    const extra = { ...PREREG, pulse: { ...PREREG.pulse, newKnob: 1 } };
    expect(() => assertPreregMatches(extra)).toThrow(/newKnob/);
  });

  it('tệp đăng ký trước tách 120 phiên thành 60 phiên chỉnh rồi 60 phiên kiểm tra, không chồng nhau', () => {
    const dates = Array.from({ length: 130 }, (_, i) => dateAt(i));
    const s = splitSessions(dates, PREREG);
    expect(s.enough).toBe(true);
    expect(s.dev).toHaveLength(60);
    expect(s.test).toHaveLength(60);
    expect(s.dev[0]).toBe(dates[10]);
    expect(s.dev[59] < s.test[0]).toBe(true);
    expect(s.test[59]).toBe(dates[129]);
    expect(splitSessions(dates.slice(0, 100), PREREG).enough).toBe(false);
  });

  it('trần/sàn theo biên độ sàn và bước giá', () => {
    expect(priceLimits(20, 'HOSE', PREREG.data.priceBand)).toEqual({ ceiling: 21.4, floor: 18.6 });
    expect(priceLimits(10.15, 'HNX', PREREG.data.priceBand)).toEqual({ ceiling: 11.1, floor: 9.2 });
  });

  it('không nhìn trước: đổi dữ liệu phiên sau không đổi kết quả các phiên trước', () => {
    const kindOf = (i: number, j: number): Kind => (['trend', 'spike', 'walk'] as Kind[])[(i + j) % 3];
    const a = dataset({ n: 10, kindOf });
    const b = dataset({ n: 10, kindOf });
    // Phá phiên cuối của mã đầu: giá và KL khác hẳn.
    const lastDate = dateAt(25 + 9);
    b[0].minutes = b[0].minutes.map((m) => (m.date.startsWith(lastDate) ? { ...m, close: m.close * 1.03, high: m.high * 1.03, volume: m.volume * 5 } : m));
    b[0].daily = b[0].daily.map((d) => (d.date === lastDate ? { ...d, close: d.close * 1.03, volume: d.volume * 5 } : d));
    const ra = runReplay(a, SMALL).results.filter((r) => r.date < lastDate);
    const rb = runReplay(b, SMALL).results.filter((r) => r.date < lastDate);
    expect(ra.length).toBeGreaterThan(0);
    expect(rb).toEqual(ra);
  });

  it('không nhìn trước: nến ngày của chính phiên đang chạy lại (giá đóng, KL cả ngày) không được dùng', () => {
    const kindOf = (): Kind => 'trend';
    const a = dataset({ n: 7, kindOf });
    const b = dataset({ n: 7, kindOf });
    const lastDate = dateAt(25 + 6);
    for (const s of b) s.daily = s.daily.map((d) => (d.date === lastDate ? { ...d, close: 21, high: 21.4, volume: d.volume * 4 } : d));
    const pick = (rs: SessionResult[]) => rs.filter((r) => r.date === lastDate);
    const ra = pick(runReplay(a, SMALL).results);
    expect(ra.length).toBe(4);
    expect(pick(runReplay(b, SMALL).results)).toEqual(ra);
  });

  it('không nhìn trước trong phiên: trạng thái ở phút m không đổi khi nến sau m đổi', () => {
    const kindOf = (): Kind => 'trend';
    const a = dataset({ n: 7, kindOf });
    const b = dataset({ n: 7, kindOf });
    const lastDate = dateAt(25 + 6);
    const cut = `${lastDate}T10:30`;
    b[1].minutes = b[1].minutes.map((m) => (m.date.startsWith(lastDate) && m.date.slice(0, 16) > cut ? { ...m, close: m.close * 0.97, low: m.low * 0.97, volume: m.volume * 3 } : m));
    const pick = (rs: SessionResult[]) => rs.find((r) => r.date === lastDate && r.symbol === 'S1')!.rows.filter((x) => x.minute <= 630);
    const ra = pick(runReplay(a, SMALL).results), rb = pick(runReplay(b, SMALL).results);
    expect(ra.length).toBeGreaterThan(50);
    expect(rb).toEqual(ra);
  });

  it('mã thanh khoản thấp bị loại theo GT trung vị phiên trước', () => {
    const d = dataset({ n: 7, kindOf: () => 'trend' });
    d[3].daily = d[3].daily.map((x) => ({ ...x, volume: 100_000 })); // 20 nghìn × 100.000 = 2 tỷ < 5 tỷ
    const { results } = runReplay(d, SMALL);
    expect(results.some((r) => r.symbol === 'S3')).toBe(false);
    expect(results.some((r) => r.symbol === 'S0')).toBe(true);
  });

  it('xu hướng bền giữ được, giằng co thì không: bền 2 giữ nhiều hơn bền 0 cùng lực, kết luận ĐẠT', () => {
    const d = dataset({ n: 5 + 12, kindOf: (i, j) => ((i + j) % 2 ? 'trend' : 'spike') });
    const { dates, results } = runReplay(d, SMALL);
    const r = evaluate(results, dates, SMALL);
    expect(r.test.sessions).toBe(6);
    expect(r.dev.sessions).toBe(6);
    expect(r.test.q1[30].n2).toBeGreaterThan(0);
    expect(r.test.q1[30].p2!).toBeGreaterThan(r.test.q1[30].p0!);
    expect(r.ci!.lo).toBeGreaterThan(0);
    expect(r.verdict).toBe('DAT');
  });

  it('bền 2 và bền 0 giữ như nhau (kết quả độc lập với độ bền): KHÔNG ĐẠT, khoảng tin cậy chứa 0', () => {
    const rnd = mulberry32(3);
    const dates = Array.from({ length: 12 }, (_, i) => dateAt(100 + i));
    const results: SessionResult[] = dates.map((date) => ({
      date, symbol: 'A',
      rows: Array.from({ length: 200 }, (_, k) => {
        const close = rnd() < 0.6 ? 1.01 : 0.99; // 60% phút ở trên P̄, không phụ thuộc trạng thái
        return { minute: 556 + k, elapsed: 16 + k, direction: 'up' as const, force: 1 + (k % 3), durability: k % 40 < 20 ? 2 : 0, rvol: 2, ofi15: 0.2, ofiLr: null, close, vwap: 1 };
      }),
    }));
    const r = evaluate(results, dates, SMALL);
    expect(r.reasons).toEqual([]);
    expect(r.ci!.lo).toBeLessThan(0);
    expect(r.ci!.hi).toBeGreaterThan(0);
    expect(r.verdict).toBe('KHONG_DAT');
  });

  it('thiếu phiên thì KHÔNG ĐỦ DỮ LIỆU và nói rõ lý do', () => {
    const d = dataset({ n: 5 + 6, kindOf: (i, j) => ((i + j) % 2 ? 'trend' : 'spike') });
    const { dates, results } = runReplay(d, SMALL);
    const r = evaluate(results, dates, SMALL);
    expect(r.verdict).toBe('KHONG_DU_DU_LIEU');
    expect(r.reasons.join(' ')).toMatch(/cần 12/);
  });

  it('câu 2: tỷ lệ phút lực ≥ 2 theo mã và số lần đổi hướng mỗi phiên', () => {
    const row = (force: number, direction: 'up' | 'down' | 'neutral') => ({ minute: 600, elapsed: 60, direction, force, durability: 0, rvol: 1, ofi15: 0, ofiLr: null, close: 1, vwap: 1 });
    const results: SessionResult[] = [
      { date: 'd1', symbol: 'A', rows: [row(2, 'up'), row(0, 'neutral'), row(0, 'down'), row(3, 'up')] }, // 2 lần đổi hướng
      { date: 'd2', symbol: 'A', rows: [row(0, 'up'), row(0, 'up'), row(0, 'up'), row(0, 'up')] }, // 0 lần
      { date: 'd1', symbol: 'B', rows: [row(0, 'down'), row(0, 'down')] },
    ];
    const q = noise(results);
    expect(q.medianShareForce2).toBeCloseTo((2 / 8 + 0) / 2, 9);
    expect(q.medianFlipsPerSession).toBe(0);
    expect(q.sessions).toBe(3);
  });

  it('câu 3: tương quan OFI15 giữa BVC và Lee–Ready chỉ trên phút có cả hai', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ minute: 600 + i, elapsed: 60 + i, direction: 'neutral' as const, force: 0, durability: 0, rvol: 1, ofi15: i / 40, ofiLr: i % 2 ? i / 40 : null, close: 1, vwap: 1 }));
    expect(bvcVsLr([{ date: 'd', symbol: 'A', rows }])).toEqual({ n: 20, r: null });
    const both = rows.map((x, i) => ({ ...x, ofiLr: 0.5 * (i / 40) + 0.1 }));
    const q = bvcVsLr([{ date: 'd', symbol: 'A', rows: both }]);
    expect(q.n).toBe(40);
    expect(q.r!).toBeCloseTo(1, 9);
  });

  it('Lee–Ready đã lưu được ghép vào để đo câu 3, còn lực vẫn chạy bằng BVC', () => {
    const d = dataset({ n: 7, kindOf: () => 'trend' });
    const lastDate = dateAt(25 + 6);
    d[0].leeReady = d[0].minutes.filter((m) => m.date.startsWith(lastDate)).map((m, i, a) => {
      const minute = Number(m.date.slice(11, 13)) * 60 + Number(m.date.slice(14, 16));
      const up = i > 0 && m.close >= a[i - 1].close;
      return { date: lastDate, minute, buy: up ? m.volume * 0.7 : m.volume * 0.3, sell: up ? m.volume * 0.3 : m.volume * 0.7, unknown: 0 };
    });
    const { results } = runReplay(d, SMALL);
    const withLr = results.find((r) => r.date === lastDate && r.symbol === 'S0')!;
    const noLr = runReplay(dataset({ n: 7, kindOf: () => 'trend' }), SMALL).results.find((r) => r.date === lastDate && r.symbol === 'S0')!;
    expect(withLr.rows.some((x) => x.ofiLr !== null)).toBe(true);
    expect(withLr.rows.map((x) => [x.force, x.durability, x.ofi15])).toEqual(noLr.rows.map((x) => [x.force, x.durability, x.ofi15]));
  });

  it('khoảng tin cậy lặp lại được với cùng hạt giống', () => {
    const d = dataset({ n: 5 + 12, kindOf: (i, j) => ((i + j) % 2 ? 'trend' : 'spike') });
    const { results } = runReplay(d, SMALL);
    const obs = observations(results, SMALL);
    const opts = { resamples: 200, seed: 42, ci: 0.95 };
    expect(bootstrapDiff(obs, 30, opts)).toEqual(bootstrapDiff(obs, 30, opts));
    expect(bootstrapDiff([], 30, opts)).toBeNull();
  });
});
