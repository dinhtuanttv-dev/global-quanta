import { describe, expect, it } from 'vitest';
import { mergeThreeWay } from './watchlistSync';
import type { WatchlistState } from '../hooks/useWatchlists';

// C2: gộp ba chiều theo bản đồng bộ cuối (base). Mỗi bên chỉ "đổi" những gì khác base.
const base: WatchlistState = { activeId: 'default', radarId: 'default', lists: [
  { id: 'default', name: 'Danh mục của tôi', tickers: ['FPT', 'VCB', 'BMP'], pinned: ['FPT'], notes: { FPT: 'giữ dài' } },
  { id: 'wl-2', name: 'Lướt', tickers: ['HPG'] },
] };
const withList = (s: WatchlistState, i: number, patch: Partial<WatchlistState['lists'][number]>): WatchlistState =>
  ({ ...s, lists: s.lists.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

describe('mergeThreeWay', () => {
  it('không bên nào đổi: giữ nguyên', () => {
    expect(mergeThreeWay(base, base, base)).toEqual(base);
  });
  it('hai bên thêm mã khác nhau: giữ cả hai, thứ tự theo máy này rồi mã máy kia thêm', () => {
    const m = mergeThreeWay(base, withList(base, 0, { tickers: ['FPT', 'VCB', 'BMP', 'HPG'] }), withList(base, 0, { tickers: ['FPT', 'VCB', 'BMP', 'MWG'] }));
    expect(m.lists[0].tickers).toEqual(['FPT', 'VCB', 'BMP', 'HPG', 'MWG']);
  });
  it('mã bị bỏ ở một bên thì bỏ, không quay lại; ghim và ghi chú của mã đó cũng đi', () => {
    const m = mergeThreeWay(base, base, withList(base, 0, { tickers: ['VCB', 'BMP'], pinned: [], notes: {} }));
    expect(m.lists[0].tickers).toEqual(['VCB', 'BMP']);
    expect(m.lists[0].pinned).toBeUndefined();
    expect(m.lists[0].notes).toBeUndefined();
  });
  it('bỏ ghim ở một bên, ghim mã khác ở bên kia: giữ cả hai thay đổi', () => {
    const m = mergeThreeWay(base, withList(base, 0, { pinned: [] }), withList(base, 0, { pinned: ['FPT', 'VCB'] }));
    expect(m.lists[0].pinned).toEqual(['VCB']);
  });
  it('ghi chú: bên nào sửa thì lấy bên đó; cả hai sửa thì lấy máy này', () => {
    const one = mergeThreeWay(base, base, withList(base, 0, { notes: { FPT: 'mây' } }));
    expect(one.lists[0].notes).toEqual({ FPT: 'mây' });
    const both = mergeThreeWay(base, withList(base, 0, { notes: { FPT: 'máy' } }), withList(base, 0, { notes: { FPT: 'mây' } }));
    expect(both.lists[0].notes).toEqual({ FPT: 'máy' });
  });
  it('đổi tên ở một bên: giữ tên mới', () => {
    expect(mergeThreeWay(base, base, withList(base, 1, { name: 'Lướt sóng' })).lists[1].name).toBe('Lướt sóng');
  });
  it('danh mục mới ở bên nào cũng giữ', () => {
    const cloud: WatchlistState = { ...base, lists: [...base.lists, { id: 'wl-b', name: 'Máy B', tickers: ['GVR'] }] };
    const local: WatchlistState = { ...base, lists: [...base.lists, { id: 'wl-a', name: 'Máy A', tickers: ['PAN'] }] };
    expect(mergeThreeWay(base, local, cloud).lists.map((l) => l.id)).toEqual(['default', 'wl-2', 'wl-a', 'wl-b']);
  });
  it('danh mục bị xoá ở một bên thì xoá, trừ khi bên kia vừa sửa nó', () => {
    const deleted: WatchlistState = { ...base, lists: [base.lists[0]] };
    expect(mergeThreeWay(base, base, deleted).lists.map((l) => l.id)).toEqual(['default']);
    expect(mergeThreeWay(base, deleted, base).lists.map((l) => l.id)).toEqual(['default']);
    const edited = withList(base, 1, { tickers: ['HPG', 'DGC'] });
    expect(mergeThreeWay(base, edited, deleted).lists[1].tickers).toEqual(['HPG', 'DGC']);
  });
  it('danh mục Radar xoá ở bên kia: Radar không trỏ vào danh mục không còn', () => {
    const local = { ...base, radarId: 'wl-2' };
    const m = mergeThreeWay(base, local, { ...base, lists: [base.lists[0]] });
    expect(m.lists.some((l) => l.id === m.radarId)).toBe(true);
  });
  it('giới hạn 60 mã mỗi danh mục', () => {
    const many = (p: string) => Array.from({ length: 40 }, (_, i) => `${p}${String(i).padStart(2, '0')}`);
    const m = mergeThreeWay(base, withList(base, 0, { tickers: many('B') }), withList(base, 0, { tickers: many('C') }));
    expect(m.lists[0].tickers).toHaveLength(60);
  });
});
