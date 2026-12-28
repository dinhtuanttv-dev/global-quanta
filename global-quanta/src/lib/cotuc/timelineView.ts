// T-282/T-283 (28/12/2026) — lớp hiển thị của tab "Lịch sự kiện & khung thời gian" (trước là Timeline điểm mua). Hàm thuần.
// CHỈ xếp nhóm, đếm và đặt chữ trên dữ liệu có sẵn: không đổi `rows`, `tier`, `status` ở nguồn vì Radar, Elite và Phòng họp AI đọc cùng dữ liệu.
// Kiểm ngược tới 2024 (T-281): bậc NEAR không dự báo được, nên ở đây chỉ còn là dòng lịch, không hiện tỷ lệ thắng hay kỳ vọng.
import type { TimelineRow } from './buy-timeline';

export type RowGroup = 'TESTED' | 'CALENDAR' | 'PAST';
export type Tone = 'ok' | 'warn' | 'muted';
export const MIN_EVENTS = 8;
/** Từ công bố tới GDKHQ: p10 = 9 ngày (187 đợt, T-281). Còn ≤ 9 ngày mà vẫn là ngày ước tính thì nhiều khả năng đợt này chưa có. */
export const NO_NOTICE_DAYS = 9;
export const HORIZONS: readonly [string, number][] = [['2 tuần', 14], ['30 ngày', 30], ['Mọi ngày', 9999]];

const ESTIMATED = new Set(['ESTIMATED', 'HISTORICAL_LAG', 'DEADLINE_ONLY']);
export const isEstimated = (r: Pick<TimelineRow, 'eventDateBasis'>) => ESTIMATED.has(r.eventDateBasis);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);

export function groupOf(r: TimelineRow, today: string): RowGroup {
  if (r.tier === 'VALIDATED') return r.status === 'PASSED' ? 'PAST' : 'TESTED';
  return r.eventDate < today ? 'PAST' : 'CALENDAR';
}

/** Kết luận của một dòng: màu theo quyết định, không theo lịch. Xanh chỉ khi đạt kiểm định, đang trong khung VÀ quyết định "Thuận lợi". */
export function conclusionOf(r: TimelineRow, today: string): { text: string; tone: Tone } {
  if (r.status === 'PASSED') return { text: `đã qua ${Math.max(1, daysBetween(r.entryToDate, today))} ngày`, tone: 'muted' };
  if (r.tier !== 'VALIDATED') return { text: 'chưa đủ bằng chứng', tone: 'muted' };
  const lv = r.decisionLevel;
  if (r.status === 'UPCOMING') return { text: `${lv === 'WATCH' ? 'Quan sát' : lv === 'AVOID' ? 'Chưa nên' : 'Chờ'} · còn ${r.sessionsToEntry} phiên`, tone: lv === 'AVOID' ? 'muted' : 'warn' };
  if (lv === 'FAVORABLE') return { text: 'Trong khung · thuận lợi', tone: 'ok' };
  if (lv === 'AVOID') return { text: 'Trong khung · chưa nên', tone: 'muted' };
  return { text: lv === 'WATCH' ? 'Trong khung · quan sát' : 'Trong khung · chưa có quyết định', tone: 'warn' };
}

/** Điều còn thiếu, nói bằng chữ thường (số gốc nằm ở phần chi tiết). */
export function evidenceText(r: TimelineRow): string {
  const out = [`${r.nEvents} đợt trước${r.nEvents < MIN_EVENTS ? ` (cần ${MIN_EVENTS})` : ''}`];
  if (r.fdrQValue > 0.1) out.push('có thể do may rủi');
  return out.join(', ');
}
export const noNoticeYet = (r: TimelineRow, today: string) => {
  const d = daysBetween(today, r.eventDate);
  return r.kind === 'DIVIDEND' && r.eventDateBasis === 'ESTIMATED' && d >= 0 && d <= NO_NOTICE_DAYS;
};
/** "W1 · Gom sớm trước Mốc 1" -> "Gom sớm trước Mốc 1" (mã cửa sổ nằm ở phần chi tiết). */
export const plainWindow = (label: string) => label.replace(/^[WE]\d\s*·\s*/, '');

/** Giá đang có: khớp gần nhất; chưa khớp thì tham chiếu và KHÔNG có % (nguồn trả giá 0, −100%). */
export function quoteView(q: { price?: number | null; refPrice?: number | null; changePct?: number | null } | undefined): { price: number | null; pct: number | null; ref: boolean } {
  if (typeof q?.price === 'number' && q.price > 0) return { price: q.price, pct: typeof q.changePct === 'number' && Number.isFinite(q.changePct) ? q.changePct : null, ref: false };
  return typeof q?.refPrice === 'number' && q.refPrice > 0 ? { price: q.refPrice, pct: null, ref: true } : { price: null, pct: null, ref: false };
}

export interface TimelineView { tested: TimelineRow[]; calendar: TimelineRow[]; past: TimelineRow[]; outside: TimelineRow[] }
export interface ViewFilter { kind: 'ALL' | TimelineRow['kind']; q: string; includeOutside: boolean }

/** `universe` null (chưa tải / nguồn lỗi) -> không coi mã nào là ngoài danh mục. */
export function buildView(rows: readonly TimelineRow[], today: string, universe: ReadonlySet<string> | null, f: ViewFilter): TimelineView {
  const q = f.q.trim().toUpperCase();
  const v: TimelineView = { tested: [], calendar: [], past: [], outside: [] };
  for (const r of rows) {
    if ((f.kind !== 'ALL' && r.kind !== f.kind) || (q && !r.ticker.includes(q))) continue;
    if (universe?.size && !universe.has(r.ticker)) { v.outside.push(r); if (!f.includeOutside) continue; }
    const g = groupOf(r, today);
    (g === 'TESTED' ? v.tested : g === 'PAST' ? v.past : v.calendar).push(r);
  }
  v.tested.sort((a, b) => a.entryFromDate.localeCompare(b.entryFromDate) || a.ticker.localeCompare(b.ticker));
  v.calendar.sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.ticker.localeCompare(b.ticker));
  v.past.sort((a, b) => b.entryToDate.localeCompare(a.entryToDate) || a.ticker.localeCompare(b.ticker));
  return v;
}

/** Số trên nút tab: mã đạt kiểm định chưa qua khung, trong danh mục — không đếm "gần đạt". */
export const testedCount = (rows: readonly TimelineRow[], universe: ReadonlySet<string> | null) =>
  new Set(rows.filter((r) => r.tier === 'VALIDATED' && r.status !== 'PASSED' && (!universe?.size || universe.has(r.ticker))).map((r) => r.ticker)).size;

/** Gộp theo tuần (thứ Hai – Chủ nhật) của ngày sự kiện. */
export function groupByWeek(rows: readonly TimelineRow[]): { key: string; end: string; rows: TimelineRow[] }[] {
  const m = new Map<string, TimelineRow[]>();
  for (const r of rows) {
    const t = Date.parse(`${r.eventDate}T00:00:00Z`), key = new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    m.set(key, [...(m.get(key) ?? []), r]);
  }
  return [...m].map(([key, list]) => ({ key, end: new Date(Date.parse(`${key}T00:00:00Z`) + 4 * 864e5).toISOString().slice(0, 10), rows: list }));
}

/** Độ phủ thật của quyết định cổ tức: chỉ đếm mã trong danh mục được tính ở lượt mới nhất. */
export function freshCoverage(states: readonly { ticker: string; asOf: string }[], universe: ReadonlySet<string> | null): { latest: string; fresh: number; total: number } | null {
  if (!states.length) return null;
  const latest = states.reduce((m, s) => (s.asOf > m ? s.asOf : m), '');
  return { latest, fresh: states.filter((s) => s.asOf === latest && (!universe?.size || universe.has(s.ticker))).length, total: universe?.size || states.length };
}
