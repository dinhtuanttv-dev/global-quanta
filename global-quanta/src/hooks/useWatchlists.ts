import { useSyncExternalStore } from "react";

// Danh mục tự chọn (Custom Watchlist) của người xem: nhiều danh mục có tên, lưu trong localStorage
// của trình duyệt (đồng bộ giữa các tab). localStorage lỗi/bị chặn -> vẫn dùng được trong phiên.

export interface Watchlist {
  id: string; name: string; tickers: string[];
  /** Ghi chú / lý do theo dõi từng mã (chuyển từ danh sách cũ, sửa được). */
  notes?: Record<string, string>;
  /** Mã được ghim lên đầu danh mục. */
  pinned?: string[];
}
/** radarId: danh mục cấp mã cho ELITE COMMAND RADAR (mặc định "Danh mục của tôi"). */
export interface WatchlistState { lists: Watchlist[]; activeId: string; radarId?: string }
type State = WatchlistState;

const KEY = "gq.watchlists.v1";
export const LEGACY_LIST_NAME = "Danh sách mã (cũ)";
const EVENT = "gq:watchlists";
export const MAX_WATCHLIST_TICKERS = 60;
/** Số mã ghim tối đa mỗi danh mục (việc còn lại của C1): ghim để đưa vài mã lên đầu, ghim quá nhiều thì mất ý nghĩa. */
export const MAX_PINNED = 10;
const TICKER_RE = /^[A-Z][A-Z0-9]{2,5}$/;

const DEFAULT: State = { lists: [{ id: "default", name: "Danh mục của tôi", tickers: [] }], activeId: "default" };
let memory: State | null = null;
let cachedRaw: string | null = null;
let cachedState: State = DEFAULT;

function read(): State {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(KEY); } catch { /* bỏ qua */ }
  if (raw === null) return memory ?? DEFAULT;
  if (raw === cachedRaw) return cachedState;
  try {
    const parsed = JSON.parse(raw) as State;
    if (!Array.isArray(parsed.lists) || !parsed.lists.length) throw new Error("rỗng");
    cachedRaw = raw;
    cachedState = {
      lists: parsed.lists,
      activeId: parsed.lists.some((l) => l.id === parsed.activeId) ? parsed.activeId : parsed.lists[0].id,
      radarId: parsed.radarId && parsed.lists.some((l) => l.id === parsed.radarId) ? parsed.radarId : undefined,
    };
    return cachedState;
  } catch {
    return memory ?? DEFAULT;
  }
}

function write(next: State) {
  memory = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* chỉ giữ trong phiên */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", onStorage); };
}

/** Tách chuỗi người dùng nhập ("fpt, hpg vnm") -> mã hợp lệ (chữ hoa, bỏ trùng) + mã sai định dạng. */
export function parseTickerInput(text: string): { valid: string[]; invalid: string[] } {
  const parts = text.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const valid: string[] = [], invalid: string[] = [];
  for (const p of parts) (TICKER_RE.test(p) ? valid : invalid).push(p);
  return { valid: [...new Set(valid)], invalid };
}

const update = (fn: (s: State) => State) => write(fn(read()));

/** Đọc/ghi NGUYÊN trạng thái — chỉ cho bộ đồng bộ đám mây (useWatchlistCloudSync). */
export const watchlistStore = {
  get: (): WatchlistState => read(),
  replace: (next: WatchlistState) => write(next),
  subscribe,
};
const mapActive = (s: State, fn: (l: Watchlist) => Watchlist): State => ({ ...s, lists: s.lists.map((l) => (l.id === s.activeId ? fn(l) : l)) });

export const watchlistActions = {
  setActive: (id: string) => update((s) => ({ ...s, activeId: id })),
  create: (name: string) => update((s) => {
    const id = `wl-${Date.now().toString(36)}`;
    return { lists: [...s.lists, { id, name: name.trim() || `Danh mục ${s.lists.length + 1}`, tickers: [] }], activeId: id };
  }),
  rename: (name: string) => update((s) => mapActive(s, (l) => ({ ...l, name: name.trim() || l.name }))),
  remove: () => update((s) => {
    const lists = s.lists.filter((l) => l.id !== s.activeId);
    return lists.length ? { lists, activeId: lists[0].id, radarId: s.radarId === s.activeId ? undefined : s.radarId } : DEFAULT;
  }),
  /** Thêm mã vào một danh mục cụ thể (VD danh mục của Radar) — nút "Quan tâm". Trả true nếu đã thêm. */
  addTo: (listId: string, ticker: string): boolean => {
    let added = false;
    update((s) => ({ ...s, lists: s.lists.map((l) => {
      if (l.id !== listId || l.tickers.includes(ticker) || l.tickers.length >= MAX_WATCHLIST_TICKERS) return l;
      added = true;
      return { ...l, tickers: [...l.tickers, ticker] };
    }) }));
    return added;
  },
  /** Bỏ mã khỏi một danh mục cụ thể — nút "Loại bỏ". Trả lại bản cũ của danh mục để hoàn tác. */
  removeFrom: (listId: string, ticker: string): Watchlist | null => {
    let before: Watchlist | null = null;
    update((s) => ({ ...s, lists: s.lists.map((l) => {
      if (l.id !== listId || !l.tickers.includes(ticker)) return l;
      before = l;
      return { ...l, tickers: l.tickers.filter((t) => t !== ticker), pinned: (l.pinned ?? []).filter((t) => t !== ticker) };
    }) }));
    return before;
  },
  /** Khôi phục nguyên trạng một danh mục (hoàn tác "Loại bỏ"). */
  restoreList: (list: Watchlist) => update((s) => ({ ...s, lists: s.lists.map((l) => (l.id === list.id ? list : l)) })),
  /** Chọn danh mục cấp mã cho ELITE COMMAND RADAR. */
  setRadarList: (id: string) => update((s) => ({ ...s, radarId: id })),
  /**
   * Gộp "Danh sách mã (cũ)" vào "Danh mục của tôi" (giữ thứ tự, ghi chú, mã ghim; tối đa 60 mã) rồi xoá
   * danh sách cũ. Chưa có "Danh mục của tôi" thì đổi tên danh sách cũ thành danh mục đó.
   */
  mergeLegacy: () => update((s) => {
    const legacy = s.lists.find((l) => l.name === LEGACY_LIST_NAME);
    if (!legacy) return s;
    const mine = s.lists.find((l) => l.id === "default");
    if (!mine) {
      const renamed: Watchlist = { ...legacy, id: "default", name: DEFAULT.lists[0].name };
      const lists = s.lists.map((l) => (l === legacy ? renamed : l));
      const fix = (id?: string) => (id === legacy.id ? "default" : id);
      return { lists, activeId: fix(s.activeId)!, radarId: fix(s.radarId) };
    }
    const tickers = [...new Set([...mine.tickers, ...legacy.tickers])].slice(0, MAX_WATCHLIST_TICKERS);
    const merged: Watchlist = {
      ...mine, tickers,
      notes: { ...(legacy.notes ?? {}), ...(mine.notes ?? {}) },
      pinned: [...new Set([...(mine.pinned ?? []), ...(legacy.pinned ?? [])])].filter((t) => tickers.includes(t)),
    };
    const lists = s.lists.filter((l) => l !== legacy).map((l) => (l === mine ? merged : l));
    const fix = (id?: string) => (id === legacy.id ? "default" : id);
    return { lists, activeId: fix(s.activeId)!, radarId: fix(s.radarId) };
  }),
  /** Xoá hẳn "Danh sách mã (cũ)" (không gộp). */
  removeLegacy: () => update((s) => {
    const lists = s.lists.filter((l) => l.name !== LEGACY_LIST_NAME);
    if (lists.length === s.lists.length) return s;
    if (!lists.length) return DEFAULT;
    const ok = (id?: string) => (id && lists.some((l) => l.id === id) ? id : undefined);
    return { lists, activeId: ok(s.activeId) ?? lists[0].id, radarId: ok(s.radarId) };
  }),
  /** Thêm mã vào danh mục đang chọn; trả số mã thực sự thêm (giới hạn 60). */
  add: (tickers: string[]) => {
    let added = 0;
    update((s) => mapActive(s, (l) => {
      const set = new Set(l.tickers);
      for (const t of tickers) if (!set.has(t) && set.size < MAX_WATCHLIST_TICKERS) { set.add(t); added++; }
      return { ...l, tickers: [...set] };
    }));
    return added;
  },
  /** Bỏ mã khỏi danh mục đang chọn (bỏ luôn ghim). Trả bản cũ của danh mục để hoàn tác bằng restoreTicker. */
  removeTicker: (ticker: string): Watchlist | null => {
    const s = read();
    return watchlistActions.removeFrom(s.activeId, ticker);
  },
  /** Đưa một mã đã bỏ về đúng vị trí, ghim và ghi chú cũ, giữ nguyên các thay đổi khác từ lúc bỏ (hoàn tác). */
  restoreTicker: (before: Watchlist, ticker: string): boolean => {
    let restored = false;
    update((s) => ({ ...s, lists: s.lists.map((l) => {
      if (l.id !== before.id || l.tickers.includes(ticker) || l.tickers.length >= MAX_WATCHLIST_TICKERS || !before.tickers.includes(ticker)) return l;
      restored = true;
      const tickers = [...l.tickers];
      tickers.splice(Math.min(before.tickers.indexOf(ticker), tickers.length), 0, ticker);
      const wasPinned = (before.pinned ?? []).indexOf(ticker);
      const pinned = [...(l.pinned ?? [])];
      if (wasPinned >= 0 && !pinned.includes(ticker)) pinned.splice(Math.min(wasPinned, pinned.length), 0, ticker);
      const oldNote = before.notes?.[ticker];
      const notes = oldNote && !l.notes?.[ticker] ? { ...(l.notes ?? {}), [ticker]: oldNote } : l.notes;
      return { ...l, tickers, pinned, ...(notes ? { notes } : {}) };
    }) }));
    return restored;
  },
  /** Thêm/bỏ một mã ở danh mục đang chọn (bỏ thì bỏ luôn ghim). Trả kết quả để giao diện báo khi đủ 60 mã. */
  toggle: (ticker: string): "added" | "removed" | "full" => {
    let result: "added" | "removed" | "full" = "full";
    update((s) => mapActive(s, (l) => {
      if (l.tickers.includes(ticker)) { result = "removed"; return { ...l, tickers: l.tickers.filter((t) => t !== ticker), pinned: (l.pinned ?? []).filter((t) => t !== ticker) }; }
      if (l.tickers.length >= MAX_WATCHLIST_TICKERS) return l;
      result = "added";
      return { ...l, tickers: [...l.tickers, ticker] };
    }));
    return result;
  },
  clear: () => update((s) => mapActive(s, (l) => ({ ...l, tickers: [] }))),
  setNote: (ticker: string, note: string | null) => update((s) => mapActive(s, (l) => {
    const notes = { ...(l.notes ?? {}) };
    if (note && note.trim()) notes[ticker] = note.trim(); else delete notes[ticker];
    return { ...l, notes };
  })),
  /** Ghim / bỏ ghim (chỉ mã đang có trong danh mục; thứ tự ghim = thứ tự bấm). Dọn luôn ghim của mã đã bỏ từ trước. */
  togglePin: (ticker: string) => update((s) => mapActive(s, (l) => {
    const pinned = (l.pinned ?? []).filter((t) => l.tickers.includes(t));
    if (pinned.includes(ticker)) return { ...l, pinned: pinned.filter((t) => t !== ticker) };
    if (!l.tickers.includes(ticker)) return { ...l, pinned };
    if (pinned.length >= MAX_PINNED) return { ...l, pinned };
    return { ...l, pinned: [...pinned, ticker] };
  })),
};

/**
 * Thứ tự hiển thị chung cho chip và bảng: mã ghim trước (theo thứ tự bấm ghim), rồi phần còn lại giữ nguyên thứ tự đưa vào.
 * Bỏ qua ghim của mã không còn trong danh sách (ghim cũ do bản trước để lại).
 */
/** Số mã đang ghim còn trong danh mục (bỏ ghim ma). */
export function pinCount(l: { tickers: string[]; pinned?: string[] }): number {
  return (l.pinned ?? []).filter((t) => l.tickers.includes(t)).length;
}

export function pinnedFirst<T>(items: T[], pinned: string[] | undefined, key: (item: T) => string): T[] {
  if (!pinned?.length) return items;
  const byKey = new Map(items.map((i) => [key(i), i]));
  const head = pinned.filter((t, i) => byKey.has(t) && pinned.indexOf(t) === i).map((t) => byKey.get(t)!);
  const set = new Set(pinned);
  return [...head, ...items.filter((i) => !set.has(key(i)))];
}

/** Lần bỏ mã gần nhất, để hiện thông báo "Hoàn tác" trong vài giây. */
export interface WatchlistUndo { ticker: string; listName: string; before: Watchlist; at: number }
let lastUndo: WatchlistUndo | null = null;
const undoListeners = new Set<() => void>();
const emitUndo = () => undoListeners.forEach((cb) => cb());
export const watchlistUndo = {
  get: (): WatchlistUndo | null => lastUndo,
  subscribe: (cb: () => void) => { undoListeners.add(cb); return () => { undoListeners.delete(cb); }; },
  /** Ghi lại lần bỏ để có thể hoàn tác. */
  push: (before: Watchlist, ticker: string) => { lastUndo = { ticker, listName: before.name, before, at: Date.now() }; emitUndo(); },
  clear: () => { if (lastUndo) { lastUndo = null; emitUndo(); } },
  /** Hoàn tác lần bỏ gần nhất; trả true nếu đã đưa mã về. */
  undo: (): boolean => {
    const u = lastUndo;
    if (!u) return false;
    lastUndo = null; emitUndo();
    return watchlistActions.restoreTicker(u.before, u.ticker);
  },
};

/** Mọi mã trong mọi danh mục (Radar dùng để giữ "xoá khỏi danh mục thì xoá khỏi Radar"). */
export function allWatchlistTickers(lists: Watchlist[]): string[] {
  return [...new Set(lists.flatMap((l) => l.tickers))];
}

/** Danh sách mã (cũ) còn tồn tại trong trình duyệt này không (để hiện nút gộp / xoá). */
export function hasLegacyList(lists: Watchlist[]): boolean {
  return lists.some((l) => l.name === LEGACY_LIST_NAME);
}

export function useWatchlists() {
  const state = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const active = state.lists.find((l) => l.id === state.activeId) ?? state.lists[0];
  const radar = state.lists.find((l) => l.id === state.radarId) ?? state.lists.find((l) => l.id === "default") ?? state.lists[0];
  return { lists: state.lists, active, radar, ...watchlistActions };
}

/** Chỉ dùng trong test. */
export function resetWatchlistsForTest() {
  memory = null; cachedRaw = null; cachedState = DEFAULT; lastUndo = null;
}
