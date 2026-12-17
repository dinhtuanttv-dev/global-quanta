// Đồng bộ ★ Danh mục theo TÀI KHOẢN qua Market Gateway (GET/PUT /api/market/watchlists, Supabase lưu, xác thực JWT).
// localStorage vẫn là bản làm việc (dùng ngay, offline); đám mây là bản chung cho mọi máy đã đăng nhập.
//  - Lần đồng bộ ĐẦU TIÊN trên một máy: GỘP máy này với đám mây (không mất danh mục nào của điện thoại hay máy tính).
//  - Sau đó: thay đổi trên máy -> đẩy lên (gom 1,5 giây); đám mây mới hơn (máy khác vừa sửa) -> kéo về, mỗi 60 giây + khi quay lại tab.
//  - C2 (17/12/2026): trước khi đẩy luôn đọc đám mây. Nếu máy khác đã sửa từ lần đồng bộ cuối, GỘP BA CHIỀU theo bản đồng bộ cuối
//    (mergeThreeWay) rồi mới đẩy, thay vì ghi đè: thêm / bỏ / ghim / ghi chú của cả hai máy đều giữ, mã đã bỏ không quay lại.
import { fetchMarketJson, isMarketGatewayEnabled } from '../services/marketDataClient';
import { getAccessToken } from '../services/api';
import { MAX_WATCHLIST_TICKERS, watchlistStore, type Watchlist, type WatchlistState } from '../hooks/useWatchlists';

const META_KEY = 'gq.watchlists.sync.v1';
const PUSH_DEBOUNCE_MS = 1500;
const PULL_EVERY_MS = 60_000;

export type SyncMode = 'off' | 'signed-out' | 'syncing' | 'synced' | 'error';
export interface SyncStatus { mode: SyncMode; at: string | null; error: string | null }

/** Hàm thuần: gộp hai trạng thái (lần đồng bộ đầu trên một máy). Cùng id -> hợp mã (đám mây trước), ghi chú/ghim hợp lại. */
export function mergeWatchlistStates(local: WatchlistState, cloud: WatchlistState): WatchlistState {
  const byId = new Map<string, Watchlist>(cloud.lists.map((l) => [l.id, l]));
  const lists: Watchlist[] = cloud.lists.map((c) => {
    const l = local.lists.find((x) => x.id === c.id);
    if (!l) return c;
    const tickers = [...new Set([...c.tickers, ...l.tickers])].slice(0, MAX_WATCHLIST_TICKERS);
    const notes = { ...(l.notes ?? {}), ...(c.notes ?? {}) };
    const pinned = [...new Set([...(c.pinned ?? []), ...(l.pinned ?? [])])].filter((t) => tickers.includes(t));
    return { ...c, tickers, ...(Object.keys(notes).length ? { notes } : {}), ...(pinned.length ? { pinned } : {}) };
  });
  for (const l of local.lists) if (!byId.has(l.id)) lists.push(l);
  const has = (id?: string) => !!id && lists.some((l) => l.id === id);
  return {
    lists,
    activeId: has(local.activeId) ? local.activeId : lists[0].id,
    ...(has(local.radarId) ? { radarId: local.radarId } : has(cloud.radarId) ? { radarId: cloud.radarId } : {}),
  };
}

// ───────────── Gộp ba chiều (C2) ─────────────
// base = bản cả máy này và đám mây cùng có ở lần đồng bộ cuối. Mỗi bên chỉ "đổi" những gì khác base; hai bên đổi khác nhau thì
// giữ cả hai. Cùng một ô (tên, ghi chú của một mã, danh mục Radar) bị cả hai sửa khác nhau thì lấy bản máy này (chưa đẩy = mới hơn).

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Một giá trị đơn: bên nào đổi so với base thì lấy bên đó; cả hai đổi -> máy này. */
function pick<T>(base: T, local: T, cloud: T): T {
  if (same(local, base)) return cloud;
  return local;
}
/**
 * Tập có thứ tự (mã, mã ghim): giữ mục cả hai còn giữ, thêm mục bên nào mới thêm, bỏ mục bên nào đã bỏ.
 * Thứ tự theo máy này, mục máy kia mới thêm nối vào sau.
 */
function mergeSet(base: string[], local: string[], cloud: string[]): string[] {
  const b = new Set(base), l = new Set(local), c = new Set(cloud);
  const keep = (t: string) => (b.has(t) ? l.has(t) && c.has(t) : l.has(t) || c.has(t));
  return [...new Set([...local, ...cloud])].filter(keep);
}

function mergeList(base: Watchlist | undefined, local: Watchlist, cloud: Watchlist): Watchlist {
  const b = base ?? { id: local.id, name: local.name, tickers: [] };
  const tickers = mergeSet(b.tickers, local.tickers, cloud.tickers).slice(0, MAX_WATCHLIST_TICKERS);
  const pinned = mergeSet(b.pinned ?? [], local.pinned ?? [], cloud.pinned ?? []).filter((t) => tickers.includes(t));
  const notes: Record<string, string> = {};
  for (const t of tickers) {
    const v = pick(b.notes?.[t], local.notes?.[t], cloud.notes?.[t]);
    if (v) notes[t] = v;
  }
  return {
    id: local.id, name: pick(b.name, local.name, cloud.name), tickers,
    ...(Object.keys(notes).length ? { notes } : {}), ...(pinned.length ? { pinned } : {}),
  };
}

/**
 * Hàm thuần: gộp bản trên máy (local) với bản đám mây (cloud) theo bản đồng bộ cuối (base).
 * Danh mục mới ở bên nào cũng giữ. Danh mục bị xoá ở một bên thì xoá, trừ khi bên kia đã sửa nó sau lần đồng bộ cuối (giữ lại để không
 * mất mã vừa thêm). Danh mục đang mở theo máy này.
 */
export function mergeThreeWay(base: WatchlistState, local: WatchlistState, cloud: WatchlistState): WatchlistState {
  const find = (s: WatchlistState, id: string) => s.lists.find((l) => l.id === id);
  const ids = [...new Set([...local.lists.map((l) => l.id), ...cloud.lists.map((l) => l.id)])];
  const lists: Watchlist[] = [];
  for (const id of ids) {
    const b = find(base, id), l = find(local, id), c = find(cloud, id);
    if (l && c) lists.push(mergeList(b, l, c));
    else if (l) { if (!b || !same(l, b)) lists.push(l); }       // đám mây đã xoá: giữ nếu máy này mới tạo / vừa sửa
    else if (c) { if (!b || !same(c, b)) lists.push(c); }       // máy này đã xoá: giữ nếu máy kia mới tạo / vừa sửa
  }
  if (!lists.length) lists.push(local.lists[0] ?? cloud.lists[0]);
  const has = (id?: string) => !!id && lists.some((x) => x.id === id);
  const radarId = [pick(base.radarId, local.radarId, cloud.radarId), local.radarId, cloud.radarId].find(has);
  return {
    lists,
    activeId: has(local.activeId) ? local.activeId : has(cloud.activeId) ? cloud.activeId : lists[0].id,
    ...(radarId ? { radarId } : {}),
  };
}

/** Dấu vân tay để so hai trạng thái (bỏ khác biệt thứ tự khoá). */
export const fingerprint = (s: WatchlistState) => JSON.stringify({
  a: s.activeId, r: s.radarId ?? null,
  l: s.lists.map((l) => [l.id, l.name, l.tickers, l.pinned ?? [], Object.entries(l.notes ?? {}).sort()]),
});

/** syncedAt = updatedAt của đám mây ở lần đồng bộ cuối; base = trạng thái lúc đó (bản gốc để gộp ba chiều; bản trước C2 chưa có). */
interface SyncMeta { syncedAt: string | null; base?: WatchlistState }
function readMeta(): SyncMeta {
  try { return JSON.parse(window.localStorage.getItem(META_KEY) ?? '{}') as SyncMeta; } catch { return { syncedAt: null }; }
}
function writeMeta(m: SyncMeta) {
  try { window.localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* bỏ qua */ }
}

async function authed<T>(init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw Object.assign(new Error('Chưa đăng nhập'), { signedOut: true });
  return fetchMarketJson<T>('/api/market/watchlists', {}, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, ...(init?.body ? { 'content-type': 'application/json' } : {}) } });
}

let status: SyncStatus = { mode: 'off', at: null, error: null };
const listeners = new Set<() => void>();
const setStatus = (next: Partial<SyncStatus>) => { status = { ...status, ...next }; listeners.forEach((f) => f()); };
export const watchlistSyncStatus = {
  get: () => status,
  subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
};

let started = false;
let applying = false;
let dirty = false;
/** Tăng mỗi lần bản trên máy đổi do người dùng: thay đổi xảy ra trong lúc đang đẩy thì vẫn còn "chưa đẩy". */
let localVersion = 0;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
/** Một lượt đồng bộ tại một thời điểm (đẩy và kéo không chồng nhau, tránh đọc base cũ). */
let queue: Promise<void> = Promise.resolve();
const serial = (fn: () => Promise<void>) => (queue = queue.then(fn, fn));

type CloudRow = { state: WatchlistState | null; updatedAt: string | null };

function apply(next: WatchlistState) {
  applying = true;
  try { watchlistStore.replace(next); } finally { applying = false; }
}

/** Đẩy bản trên máy lên. Đọc đám mây trước: máy khác đã sửa từ lần đồng bộ cuối thì gộp ba chiều rồi mới đẩy (không ghi đè). */
async function pushNow() {
  setStatus({ mode: 'syncing' });
  const cloud = await authed<CloudRow>();
  const meta = readMeta();
  const version = localVersion;
  let state = watchlistStore.get();
  if (cloud.state && cloud.updatedAt && meta.syncedAt && cloud.updatedAt > meta.syncedAt) {
    // Bản trước C2 chưa lưu base: coi như lần đầu (hợp hai bên) để không mất thay đổi nào của hai máy.
    const merged = meta.base ? mergeThreeWay(meta.base, state, cloud.state) : mergeWatchlistStates(state, cloud.state);
    if (fingerprint(merged) !== fingerprint(state)) apply(merged);
    state = merged;
  }
  const res = await authed<{ state?: WatchlistState; updatedAt: string }>({ method: 'PUT', body: JSON.stringify({ state }) });
  const saved = res.state ?? state;
  if (localVersion === version) {
    dirty = false;
    // Máy chủ lọc bớt (mã sai định dạng, quá 60 mã...): dùng đúng bản đã lưu để máy này và đám mây khớp nhau.
    if (fingerprint(saved) !== fingerprint(watchlistStore.get())) apply(saved);
  }
  writeMeta({ syncedAt: res.updatedAt, base: saved });
  setStatus({ mode: 'synced', at: res.updatedAt, error: null });
}

const reportError = (e: unknown) => {
  const err = e as Error & { signedOut?: boolean };
  setStatus(err.signedOut ? { mode: 'signed-out', error: null } : { mode: 'error', error: err.message });
};
/** Lượt đẩy theo hẹn 1,5 giây: lượt kéo vừa rồi đã đẩy xong thì thôi. */
const push = () => serial(() => (dirty ? pushNow() : Promise.resolve()).catch(reportError));

async function pullNow() {
  try {
    if (dirty) { await pushNow(); return; }
    const cloud = await authed<CloudRow>();
    const meta = readMeta();
    const local = watchlistStore.get();
    if (!cloud.state) { await pushNow(); return; }                                    // tài khoản chưa có bản đám mây
    // Còn thay đổi chưa đẩy từ lần mở trước (đóng tab trong 1,5 giây): khác bản đồng bộ cuối -> đẩy (gộp nếu đám mây mới hơn).
    if (meta.syncedAt && meta.base && fingerprint(local) !== fingerprint(meta.base)) { await pushNow(); return; }
    if (!meta.syncedAt) {                                                               // máy này đồng bộ lần đầu -> gộp
      const merged = mergeWatchlistStates(local, cloud.state);
      if (fingerprint(merged) !== fingerprint(local)) apply(merged);
      if (fingerprint(merged) !== fingerprint(cloud.state)) { await pushNow(); return; }
      writeMeta({ syncedAt: cloud.updatedAt, base: cloud.state });
    } else if (cloud.updatedAt && cloud.updatedAt > meta.syncedAt) {                    // máy khác vừa sửa -> kéo về
      if (dirty) { await pushNow(); return; }                                           // vừa sửa trong lúc đọc -> gộp khi đẩy
      if (fingerprint(cloud.state) !== fingerprint(local)) apply(cloud.state);
      writeMeta({ syncedAt: cloud.updatedAt, base: cloud.state });
    } else if (!meta.base) writeMeta({ syncedAt: meta.syncedAt, base: cloud.state });  // bản trước C2: lưu base từ nay
    setStatus({ mode: 'synced', at: cloud.updatedAt ?? status.at, error: null });
  } catch (e) {
    reportError(e);
  }
}
const pull = () => serial(pullNow);

/** Khởi động MỘT lần cho cả ứng dụng (gọi trong component luôn hiện, VD MarketFeed). Trả hàm dừng (test). */
export function startWatchlistCloudSync(): () => void {
  if (started || typeof window === 'undefined' || !isMarketGatewayEnabled()) return () => {};
  started = true;
  const unsub = watchlistStore.subscribe(() => {
    if (applying) return;
    dirty = true;
    localVersion++;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { void push(); }, PUSH_DEBOUNCE_MS);
  });
  const onFocus = () => { if (document.visibilityState === 'visible') void pull(); };
  document.addEventListener('visibilitychange', onFocus);
  const timer = setInterval(() => { if (document.visibilityState === 'visible') void pull(); }, PULL_EVERY_MS);
  void pull();
  return () => {
    unsub(); clearInterval(timer); clearTimeout(pushTimer);
    document.removeEventListener('visibilitychange', onFocus);
    started = false;
  };
}
