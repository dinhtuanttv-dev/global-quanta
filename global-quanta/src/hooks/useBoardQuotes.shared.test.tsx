// T-042 L3: useBoardQuotes dùng luồng chung khi Gateway báo streamSession; tắt thì subscribeMarket như main.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const feat = vi.hoisted(() => ({ streamSession: false }));
const spies = vi.hoisted(() => ({ subscribe: vi.fn(), retain: vi.fn(), release: vi.fn(), stop: vi.fn() }));
vi.mock('./useMarketFeatures', async (orig) => {
  const real = await orig<typeof import('./useMarketFeatures')>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, streamSession: feat.streamSession }) };
});
vi.mock('../services/marketDataClient', async (orig) => {
  const real = await orig<typeof import('../services/marketDataClient')>();
  return { ...real, isMarketGatewayEnabled: () => true, fetchMarketJson: vi.fn(async () => ({ quotes: {} })),
    subscribeMarket: (o: unknown) => { spies.subscribe(o); return spies.stop; } };
});
vi.mock('../services/marketStreamStore', () => ({
  marketStreamStore: () => ({ retain: (syms: string[], fn: (q: unknown) => void) => { spies.retain(syms, fn); return spies.release; } }),
}));

import { useBoardQuotes, type BoardState } from './useBoardQuotes';
import { fetchMarketJson } from '../services/marketDataClient';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | null = null;
let snap: (BoardState & { now: number }) | null = null;
function Harness({ symbols }: { symbols: string[] }) { snap = useBoardQuotes(symbols, { flushMs: 20 }); return null; }
const render = (symbols: string[]) => act(async () => { root!.render(<Harness symbols={symbols} />); });

beforeEach(() => { vi.useFakeTimers(); for (const s of Object.values(spies)) s.mockClear(); root = createRoot(document.createElement('div')); });
afterEach(() => { act(() => root?.unmount()); root = null; vi.useRealTimers(); });

describe('useBoardQuotes + luồng chung', () => {
  it('cờ tắt: subscribeMarket như main, không đụng kho chung', async () => {
    feat.streamSession = false;
    await render(['FPT', 'HPG']);
    expect(spies.subscribe).toHaveBeenCalledTimes(1);
    expect(spies.retain).not.toHaveBeenCalled();
  });

  it('cờ bật: retain kho chung; đổi mã -> release + retain (không mở EventSource riêng); quote vào bảng', async () => {
    feat.streamSession = true;
    await render(['FPT']);
    expect(spies.retain).toHaveBeenCalledTimes(1);
    expect(spies.retain.mock.calls[0][0]).toEqual(['FPT']);
    await render(['FPT', 'HPG']);
    expect(spies.release).toHaveBeenCalledTimes(1);
    expect(spies.retain.mock.calls[spies.retain.mock.calls.length - 1]?.[0]).toEqual(['FPT', 'HPG']);
    expect(spies.subscribe).not.toHaveBeenCalled();
    const onQuote = spies.retain.mock.calls[spies.retain.mock.calls.length - 1]?.[1] as (q: unknown) => void;
    await act(async () => { onQuote({ symbol: 'HPG', price: 27000 }); await vi.advanceTimersByTimeAsync(25); });
    expect(snap?.quotes.HPG?.price).toBe(27000);
  });

  it('cờ bật: bản chỉ có trường đổi đến trước ảnh chụp -> ảnh chụp lấp trường thiếu, giá stream giữ nguyên', async () => {
    feat.streamSession = true;
    let resolve: (v: unknown) => void = () => {};
    vi.mocked(fetchMarketJson).mockImplementationOnce(() => new Promise((r) => { resolve = r; }) as never);
    await render(['VCB']);
    const onQuote = spies.retain.mock.calls[spies.retain.mock.calls.length - 1][1] as (q: unknown) => void;
    await act(async () => { onQuote({ symbol: 'VCB', price: 91000 }); await vi.advanceTimersByTimeAsync(25); });
    await act(async () => { resolve({ quotes: { VCB: { symbol: 'VCB', price: 90000, ceiling: 96000, floor: 84000, refPrice: 90000 } } }); await vi.advanceTimersByTimeAsync(5); });
    expect(snap?.quotes.VCB).toMatchObject({ price: 91000, ceiling: 96000, floor: 84000, refPrice: 90000 });
  });

  it('cờ bật: đứng yên không vẽ lại mỗi nhịp (chỉ sau 5 s)', async () => {
    feat.streamSession = true;
    await render(['FPT']);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const n0 = snap!.now;
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(snap!.now).toBe(n0);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
    expect(snap!.now).toBeGreaterThan(n0);
  });
});
