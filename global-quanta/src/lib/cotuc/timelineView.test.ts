// T-282/T-283 — lớp hiển thị tab Lịch sự kiện & khung thời gian. Dòng mẫu lấy từ production 28/12/2026.
import { describe, expect, it } from 'vitest';
import type { TimelineRow } from './buy-timeline';
import { buildView, conclusionOf, evidenceText, freshCoverage, groupByWeek, groupOf, noNoticeYet, plainWindow, quoteView, testedCount } from './timelineView';

const T = '2026-12-28';
const row = (o: Partial<TimelineRow>): TimelineRow => ({
  id: 'x', ticker: 'GMD', sector: 'Vận tải biển', kind: 'DIVIDEND', tier: 'NEAR', status: 'IN_WINDOW', eventLabel: 'GDKHQ', eventDate: '2027-04-19', eventDateBasis: 'ESTIMATED',
  windowId: 'w1', windowLabel: 'W1 · Gom sớm trước Mốc 1', entryFrom: -75, entryTo: -60, exitOffset: 0, entryFromDate: '2026-12-24', entryToDate: '2027-01-15', exitDate: '2027-04-19',
  sessionsToEntry: -2, nEvents: 5, winRate: 0.8, probability: null, netExpectancy: 0.034, netExpectancyLcb: 0.02, fdrQValue: 0.055, decisionLevel: 'AVOID', missing: ['cần ≥ 8 đợt (đang 5)'], ...o,
});
const bmp = row({ id: 'b', ticker: 'BMP', tier: 'VALIDATED', status: 'UPCOMING', eventDate: '2027-05-11', entryFromDate: '2027-01-14', entryToDate: '2027-02-11', sessionsToEntry: 12, nEvents: 10, decisionLevel: 'WATCH', missing: [] });
const vgr = row({ id: 'v', ticker: 'VGR', tier: 'VALIDATED', status: 'PASSED', eventDate: '2027-01-27', entryToDate: '2026-11-02' });
const mcp = row({ id: 'm', ticker: 'MCP', kind: 'EARNINGS', status: 'UPCOMING', eventDate: '2027-01-21', eventDateBasis: 'HISTORICAL_LAG', nEvents: 6, fdrQValue: 0.51, decisionLevel: null });
const all = { kind: 'ALL', q: '', includeOutside: false } as const;

describe('kết luận theo quyết định, không theo lịch', () => {
  it('GMD gần đạt đang trong khung: không bao giờ xanh', () => expect(conclusionOf(row({}), T)).toEqual({ text: 'chưa đủ bằng chứng', tone: 'muted' }));
  it('xanh chỉ khi đạt kiểm định + trong khung + thuận lợi', () => {
    const v = (decisionLevel: TimelineRow['decisionLevel'], status: TimelineRow['status'] = 'IN_WINDOW') => conclusionOf(row({ tier: 'VALIDATED', decisionLevel, status, sessionsToEntry: 12 }), T);
    expect(v('FAVORABLE').tone).toBe('ok');
    expect(v('WATCH')).toEqual({ text: 'Trong khung · quan sát', tone: 'warn' });
    expect(v('AVOID')).toEqual({ text: 'Trong khung · chưa nên', tone: 'muted' });
    expect(v(null).tone).toBe('warn');
    expect(v('FAVORABLE', 'UPCOMING')).toEqual({ text: 'Chờ · còn 12 phiên', tone: 'warn' });
    expect(v('AVOID', 'UPCOMING').tone).toBe('muted');
  });
  it('đã qua: ghi số ngày thật', () => expect(conclusionOf(vgr, T).text).toBe('đã qua 56 ngày'));
});

describe('xếp nhóm và đếm', () => {
  it('gần đạt mà sự kiện chưa tới là dòng lịch, kể cả khi khung vào đã qua; sự kiện đã qua thì vào nhóm đã qua', () => {
    expect(groupOf(row({ status: 'PASSED', eventDate: '2027-02-11' }), T)).toBe('CALENDAR');
    expect(groupOf(row({ eventDate: '2026-12-27' }), T)).toBe('PAST');
    expect(groupOf(row({ eventDate: T }), T)).toBe('CALENDAR');
    expect(groupOf(bmp, T)).toBe('TESTED');
    expect(groupOf(vgr, T)).toBe('PAST');
  });
  it('tách mã ngoài danh mục; chưa biết danh mục thì không ẩn mã nào', () => {
    const u = new Set(['GMD', 'BMP', 'VGR']);
    const v = buildView([row({}), bmp, vgr, mcp], T, u, all);
    expect([v.tested, v.calendar, v.past, v.outside].map((l) => l.map((r) => r.ticker))).toEqual([['BMP'], ['GMD'], ['VGR'], ['MCP']]);
    expect(buildView([mcp], T, u, { ...all, includeOutside: true }).calendar).toHaveLength(1);
    expect(buildView([mcp], T, null, all).outside).toHaveLength(0);
    expect(buildView([mcp], T, new Set(), all).calendar).toHaveLength(1);
  });
  it('lịch xếp theo ngày sự kiện, lọc loại và mã', () => {
    expect(buildView([row({}), mcp], T, null, all).calendar.map((r) => r.ticker)).toEqual(['MCP', 'GMD']);
    expect(buildView([row({}), mcp], T, null, { ...all, kind: 'EARNINGS' }).calendar.map((r) => r.ticker)).toEqual(['MCP']);
    expect(buildView([row({}), mcp], T, null, { ...all, q: ' gm ' }).calendar.map((r) => r.ticker)).toEqual(['GMD']);
  });
  it('số trên nút: chỉ mã đạt kiểm định chưa qua, trong danh mục', () => {
    expect(testedCount([row({}), bmp, vgr, mcp], null)).toBe(1);
    expect(testedCount([bmp], new Set(['FPT']))).toBe(0);
    expect(testedCount([bmp, { ...bmp, id: 'b2', kind: 'EARNINGS' }], null)).toBe(1); // hai dòng cùng mã đếm một
  });
  it('gộp tuần từ thứ Hai, Chủ nhật thuộc tuần trước', () => {
    const g = groupByWeek([row({ eventDate: '2027-01-22' }), row({ eventDate: '2027-01-24' }), row({ eventDate: '2027-01-25' })]);
    expect(g.map((w) => [w.key, w.end, w.rows.length])).toEqual([['2027-01-18', '2027-01-22', 2], ['2027-01-25', '2027-01-29', 1]]);
  });
});

describe('chữ và số', () => {
  it('giá chưa khớp: tham chiếu, không có −100%', () => {
    expect(quoteView({ price: 0, refPrice: 27100, changePct: -100 })).toEqual({ price: 27100, pct: null, ref: true });
    expect(quoteView({ price: 0, refPrice: 0, changePct: -100 })).toEqual({ price: null, pct: null, ref: false });
    expect(quoteView({ price: 46500, refPrice: 46000, changePct: 1.09 })).toEqual({ price: 46500, pct: 1.09, ref: false });
    expect(quoteView(undefined).price).toBeNull();
  });
  it('bằng chứng nói bằng chữ thường', () => {
    expect(evidenceText(mcp)).toBe('6 đợt trước (cần 8), có thể do may rủi');
    expect(evidenceText(row({ nEvents: 9, fdrQValue: 0.05 }))).toBe('9 đợt trước');
    expect(plainWindow('W1 · Gom sớm trước Mốc 1')).toBe('Gom sớm trước Mốc 1');
  });
  it('sát ngày mà chưa có công bố: chỉ GDKHQ ước tính, còn ≤ 9 ngày', () => {
    expect(noNoticeYet(row({ eventDate: '2027-01-06' }), T)).toBe(true);
    expect(noNoticeYet(row({ eventDate: '2027-01-07' }), T)).toBe(false);
    expect(noNoticeYet(row({ eventDate: '2027-01-06', eventDateBasis: 'CONFIRMED' }), T)).toBe(false);
  });
  it('độ phủ chỉ đếm lượt mới nhất, trong danh mục', () => {
    const s = [{ ticker: 'BMP', asOf: '2026-12-27' }, { ticker: 'FMC', asOf: '2026-12-27' }, { ticker: 'GMD', asOf: '2026-11-22' }];
    expect(freshCoverage(s, new Set(['BMP', 'GMD', 'FPT']))).toEqual({ latest: '2026-12-27', fresh: 1, total: 3 });
    expect(freshCoverage([], null)).toBeNull();
  });
});
