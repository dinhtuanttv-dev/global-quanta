import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fingerprint, mergeWatchlistStates, startWatchlistCloudSync, watchlistSyncStatus } from './watchlistSync';
import { resetWatchlistsForTest, watchlistStore, type WatchlistState } from '../hooks/useWatchlists';

vi.mock('../services/api', () => ({ getAccessToken: vi.fn(async () => 'tok') }));

const pc: WatchlistState = { activeId: 'default', radarId: 'default', lists: [{ id: 'default', name: 'Danh mục của tôi', tickers: ['FPT', 'VCB', 'BMP'], pinned: ['FPT'] }] };
const phone: WatchlistState = { activeId: 'default', lists: [
  { id: 'default', name: 'Danh mục của tôi', tickers: ['PAN', 'SBT', 'FRT', 'FPT'] },
  { id: 'wl-phone', name: 'Điện thoại', tickers: ['GVR'] },
] };

describe('mergeWatchlistStates (lần đồng bộ đầu trên một máy)', () => {
  it('không mất danh mục/mã nào: hợp mã cùng id (đám mây trước), thêm danh mục chỉ có ở máy này', () => {
    const m = mergeWatchlistStates(phone, pc);
    expect(m.lists.map((l) => l.id)).toEqual(['default', 'wl-phone']);
    expect(m.lists[0].tickers).toEqual(['FPT', 'VCB', 'BMP', 'PAN', 'SBT', 'FRT']);
    expect(m.lists[0].pinned).toEqual(['FPT']);
    expect(m.radarId).toBe('default');
  });
  it('giới hạn 60 mã mỗi danh mục', () => {
    const many = (p: string) => Array.from({ length: 40 }, (_, i) => `${p}${String(i).padStart(2, '0')}`);
    const m = mergeWatchlistStates({ activeId: 'default', lists: [{ id: 'default', name: 'A', tickers: many('B') }] }, { activeId: 'default', lists: [{ id: 'default', name: 'A', tickers: many('C') }] });
    expect(m.lists[0].tickers).toHaveLength(60);
  });
});

describe('startWatchlistCloudSync', () => {
  let cloud: { state: WatchlistState | null; updatedAt: string | null };
  let puts: WatchlistState[];
  beforeEach(() => {
    vi.stubEnv('VITE_MARKET_GATEWAY_ENABLED', 'true');
    window.localStorage.clear();
    resetWatchlistsForTest();
    puts = [];
    cloud = { state: pc, updatedAt: '2026-10-03T08:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { state: WatchlistState };
        puts.push(body.state);
        cloud = { state: body.state, updatedAt: '2026-10-03T09:00:00.000Z' };
        return new Response(JSON.stringify({ state: body.state, updatedAt: cloud.updatedAt }));
      }
      return new Response(JSON.stringify(cloud));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('máy mới (điện thoại) đồng bộ lần đầu: gộp với máy tính, đẩy bản gộp lên, trạng thái "đã đồng bộ"', async () => {
    watchlistStore.replace(phone);
    const stop = startWatchlistCloudSync();
    await vi.waitFor(() => expect(watchlistSyncStatus.get().mode).toBe('synced'));
    expect(watchlistStore.get().lists[0].tickers).toEqual(['FPT', 'VCB', 'BMP', 'PAN', 'SBT', 'FRT']);
    expect(puts).toHaveLength(1);
    expect(fingerprint(puts[0])).toBe(fingerprint(watchlistStore.get()));
    stop();
  });

  it('thay đổi trên máy được đẩy lên đám mây (gom 1,5 giây)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    watchlistStore.replace(pc);
    window.localStorage.setItem('gq.watchlists.sync.v1', JSON.stringify({ syncedAt: '2026-10-03T08:00:00.000Z' }));
    const stop = startWatchlistCloudSync();
    await vi.waitFor(() => expect(watchlistSyncStatus.get().mode).toBe('synced'));
    expect(puts).toHaveLength(0); // cùng bản -> không đẩy
    watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], tickers: [...pc.lists[0].tickers, 'HPG'] }] });
    await vi.advanceTimersByTimeAsync(1600);
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].lists[0].tickers).toContain('HPG');
    stop();
    vi.useRealTimers();
  });

  // C2: hai máy giả. Máy A là máy chạy đồng bộ trong test; máy B được giả bằng cách sửa thẳng bản đám mây (như B vừa đẩy lên).
  describe('hai máy sửa cùng lúc (trong 60 giây) không ghi đè nhau', () => {
    const syncedPc = () => window.localStorage.setItem('gq.watchlists.sync.v1', JSON.stringify({ syncedAt: '2026-10-03T08:00:00.000Z', base: pc }));
    const deviceB = (next: WatchlistState) => { cloud = { state: next, updatedAt: '2026-10-03T08:30:00.000Z' }; };
    const startSynced = async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      watchlistStore.replace(pc);
      syncedPc();
      const stop = startWatchlistCloudSync();
      await vi.waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());           // lượt kéo đầu đã chạy xong
      await vi.waitFor(() => expect(watchlistSyncStatus.get().mode).toBe('synced'));
      return () => { stop(); vi.useRealTimers(); };
    };

    it('A ghim BMP, B bỏ VCB: kết quả giữ cả hai, VCB không quay lại', async () => {
      const stop = await startSynced();
      deviceB({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'BMP'] }] });             // B bỏ VCB
      watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], pinned: ['FPT', 'BMP'] }] }); // A ghim BMP, chưa đẩy
      await vi.advanceTimersByTimeAsync(1600);
      await vi.waitFor(() => expect(puts).toHaveLength(1));
      expect(puts[0].lists[0].tickers).toEqual(['FPT', 'BMP']);
      expect(puts[0].lists[0].pinned).toEqual(['FPT', 'BMP']);
      expect(watchlistStore.get().lists[0].tickers).toEqual(['FPT', 'BMP']);
      expect(watchlistStore.get().lists[0].pinned).toEqual(['FPT', 'BMP']);
      // Lượt kéo 60 giây sau: VCB vẫn không quay lại, ghim của A vẫn còn.
      await vi.advanceTimersByTimeAsync(60_000);
      expect(watchlistStore.get().lists[0].tickers).not.toContain('VCB');
      expect(cloud.state?.lists[0].pinned).toEqual(['FPT', 'BMP']);
      stop();
    });

    it('A bỏ BMP, B thêm HPG: kết quả có HPG và không có BMP', async () => {
      const stop = await startSynced();
      deviceB({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'HPG'] }] });
      watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB'] }] });
      await vi.advanceTimersByTimeAsync(1600);
      await vi.waitFor(() => expect(puts).toHaveLength(1));
      expect(puts[0].lists[0].tickers).toEqual(['FPT', 'VCB', 'HPG']);
      expect(watchlistStore.get().lists[0].tickers).toEqual(['FPT', 'VCB', 'HPG']);
      stop();
    });

    it('lượt kéo 60 giây gặp máy đang có thay đổi chưa đẩy: gộp, không ghi đè bản của B', async () => {
      const stop = await startSynced();
      deviceB({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'MWG'] }] });
      watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'HPG'] }] });
      window.dispatchEvent(new Event('visibilitychange'));                                   // kéo ngay, trước khi hết 1,5 giây
      await vi.waitFor(() => expect(puts.length).toBeGreaterThan(0));
      expect(puts[0].lists[0].tickers).toEqual(['FPT', 'VCB', 'BMP', 'HPG', 'MWG']);
      stop();
    });

    it('máy đồng bộ từ trước bản này (chưa có bản gốc): hợp hai bên một lần, không mất mã vừa thêm ở máy kia', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      watchlistStore.replace(pc);
      window.localStorage.setItem('gq.watchlists.sync.v1', JSON.stringify({ syncedAt: '2026-10-03T08:00:00.000Z' }));
      cloud = { state: { ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'MWG'] }] }, updatedAt: '2026-10-03T08:30:00.000Z' };
      const stop = startWatchlistCloudSync();
      watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'HPG'] }] }); // sửa ngay khi mở
      await vi.advanceTimersByTimeAsync(1600);
      await vi.waitFor(() => expect(puts.length).toBeGreaterThan(0));
      expect([...puts[0].lists[0].tickers].sort()).toEqual(['BMP', 'FPT', 'HPG', 'MWG', 'VCB']);
      stop();
      vi.useRealTimers();
    });

    it('đóng tab trước khi kịp đẩy: lần mở sau vẫn đẩy thay đổi đó và gộp với bản của B', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      watchlistStore.replace({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB'] }] });   // A bỏ BMP rồi đóng tab
      syncedPc();
      deviceB({ ...pc, lists: [{ ...pc.lists[0], tickers: ['FPT', 'VCB', 'BMP', 'MWG'] }] });       // B thêm MWG
      const stop = startWatchlistCloudSync();
      await vi.waitFor(() => expect(puts.length).toBeGreaterThan(0));
      expect(puts[0].lists[0].tickers).toEqual(['FPT', 'VCB', 'MWG']);
      expect(watchlistStore.get().lists[0].tickers).toEqual(['FPT', 'VCB', 'MWG']);
      stop();
      vi.useRealTimers();
    });
  });
});
