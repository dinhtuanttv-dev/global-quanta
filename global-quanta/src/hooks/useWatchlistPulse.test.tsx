import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowMinute } from '../lib/watchlistPulse';
import { subscribeMarket } from '../services/marketDataClient';

const feat = vi.hoisted(() => ({ watchlistPulse: false }));
vi.mock('./useMarketFeatures', async (orig) => {
  const real = await orig<typeof import('./useMarketFeatures')>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, watchlistPulse: feat.watchlistPulse }) };
});

import { useWatchlistPulse, type WatchlistPulse } from './useWatchlistPulse';

class FakeEventSource {
  static all: FakeEventSource[] = [];
  url: string;
  listeners: Record<string, ((e: MessageEvent) => void)[]> = {};
  onerror: (() => void) | null = null;
  closed = false;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.all.push(this);
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    (this.listeners[type] ??= []).push(fn);
  }
  emit(type: string, data: unknown) {
    for (const fn of this.listeners[type] ?? []) fn({ data: JSON.stringify(data) } as MessageEvent);
  }
  close() {
    this.closed = true;
  }
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const AVG = 1_000_000;
const REF = 20_000;
const BASELINE = {
  curves: { HOSE: { exchange: 'HOSE', days: 20, tickers: 50, f: Array.from({ length: 52 }, (_, i) => Math.min(1, (i * 5) / 255)) }, HNX: null, UPCOM: null },
  symbols: { FPT: { exchange: 'HOSE', avgVol20: AVG, atr14Pct: 2 }, HPG: { exchange: 'HOSE', avgVol20: AVG, atr14Pct: 2 } },
};

/** Phiên tăng đều có KL lớn từ 9:16 tới `last`. */
function uptrend(last: number): FlowMinute[] {
  const out: FlowMinute[] = [];
  let cum = (15 / 255) * AVG, pv = cum * REF;
  for (let m = 9 * 60 + 16, k = 0; m <= last; m++, k++) {
    const close = REF + 15 * k, volume = Math.round((AVG / 255) * 3.5);
    cum += volume;
    pv += close * volume;
    out.push({ minute: m, buy: Math.round(volume * 0.7), sell: volume - Math.round(volume * 0.7), unknown: 0, volume, close, vwap: pv / cum, cumVolume: cum });
  }
  return out;
}

const flow = (minutes: FlowMinute[], mode: 'snapshot' | 'delta') => ({
  symbol: 'FPT', date: '2026-12-16', through: minutes[minutes.length - 1]!.minute, mode, source: 'BVC', coverage: 0, vwap: minutes[minutes.length - 1]!.vwap, minutes,
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('useWatchlistPulse', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    FakeEventSource.all = [];
    vi.stubEnv('VITE_MARKET_GATEWAY_ENABLED', 'true');
    vi.stubGlobal('EventSource', FakeEventSource);
    fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => BASELINE }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    feat.watchlistPulse = false;
  });

  it('cờ tắt: không gọi số nền, không mở EventSource, trả rỗng như main', async () => {
    let result: WatchlistPulse | undefined;
    function Probe() { result = useWatchlistPulse(['FPT', 'HPG']); return null; }
    const root = createRoot(document.createElement('div'));
    act(() => root.render(<Probe />));
    await flush();
    expect(FakeEventSource.all).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toEqual({});
    act(() => root.unmount());
  });

  it('một EventSource flow=1 cho cả danh mục; đổi thứ tự hay vẽ lại không mở lại', async () => {
    feat.watchlistPulse = true;
    let list = ['hpg', 'FPT'];
    function Probe() { useWatchlistPulse(list); return null; }
    const root = createRoot(document.createElement('div'));
    act(() => root.render(<Probe />));
    await flush();
    expect(FakeEventSource.all).toHaveLength(1);
    const url = new URL(FakeEventSource.all[0].url, 'http://x');
    expect(url.searchParams.get('symbols')).toBe('FPT,HPG');
    expect(url.searchParams.get('flow')).toBe('1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    list = ['FPT', 'HPG', 'FPT'];
    act(() => root.render(<Probe />));
    act(() => root.render(<Probe />));
    await flush();
    expect(FakeEventSource.all).toHaveLength(1);
    expect(FakeEventSource.all[0].closed).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(FakeEventSource.all[0].closed).toBe(true);
  });

  it('tính lực từ tin flow; tin không đổi gì thì không vẽ lại', async () => {
    feat.watchlistPulse = true;
    let result: WatchlistPulse = {};
    let renders = 0;
    function Probe() { renders++; result = useWatchlistPulse(['FPT']); return null; }
    const root = createRoot(document.createElement('div'));
    act(() => root.render(<Probe />));
    await flush();
    const es = FakeEventSource.all[0];
    const minutes = uptrend(10 * 60);
    act(() => {
      es.emit('quote', { symbol: 'FPT', price: 20_600, refPrice: REF, ceiling: 21_400, floor: 18_600 });
      es.emit('flow', flow(minutes.slice(0, -1), 'snapshot'));
    });
    expect(result.FPT.direction).toBe('up');
    expect(result.FPT.force).toBeGreaterThanOrEqual(1);
    const shown = result.FPT;

    // Tin delta của phút đã có, hay quote chỉ đổi giá khớp: không vẽ lại.
    const before = renders;
    act(() => {
      es.emit('flow', flow(minutes.slice(-2, -1), 'delta'));
      es.emit('quote', { symbol: 'FPT', price: 20_610, refPrice: REF, ceiling: 21_400, floor: 18_600 });
      es.emit('flow', { ...flow(minutes.slice(-1), 'delta'), symbol: 'VNM' });
    });
    expect(renders).toBe(before);
    expect(result.FPT).toBe(shown);

    // Phút mới: lực/độ bền vẫn như cũ thì cũng không vẽ lại; trạng thái nội bộ đã tiến tới phút mới.
    act(() => es.emit('flow', flow(minutes.slice(-1), 'delta')));
    expect(result.FPT.force).toBeGreaterThanOrEqual(shown.force);
    act(() => root.unmount());
  });

  it('subscribeMarket không bật flow thì URL giống main và không nghe tin flow', () => {
    const stop = subscribeMarket({ symbols: ['FPT'], onFlow: () => { throw new Error('không được gọi'); } });
    const es = FakeEventSource.all[0];
    expect(new URL(es.url, 'http://x').searchParams.has('flow')).toBe(false);
    expect(es.listeners.flow).toBeUndefined();
    stop();
  });
});
