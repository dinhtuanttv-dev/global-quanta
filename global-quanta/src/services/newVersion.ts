// T-267: thẻ mở sẵn từ trước khi web triển khai bản mới. Gói chính cũ vẫn chạy nhưng các tệp tải sau của nó đã bị xoá trên máy chủ (404) -> bảng hỏng, bấm
// "Thử lại" không cứu được; bảng đã tải thì cứ hiện bản cũ mà không ai biết. Cách chữa: hỏi trang chủ xem gói chính đã đổi chưa.
export type VersionState = "same" | "new";
const MAIN = /\/assets\/index-[\w-]+\.js/;
/** Tên gói chính trong một đoạn HTML / danh sách đường dẫn; null khi không có (máy phát triển). */
export const mainAsset = (text: string): string | null => MAIN.exec(text)?.[0] ?? null;

/** Hỏi lại thưa nhất chừng này khi người dùng quay lại trang, và định kỳ khi trang đang hiện. */
export const CHECK_MS = 5 * 60_000;
const RELOAD_KEY = "gq.newVersion.reloadAt", RELOAD_GAP = 10 * 60_000;

export interface WatchDeps { own: string | null; load: () => Promise<string>; now?: () => number; reload: () => void; typing: () => boolean; storage: Pick<Storage, "getItem" | "setItem"> }
export interface Watcher { check: (force?: boolean) => Promise<VersionState>; /** Một tệp của trang không tải được. */ chunkFailed: () => Promise<void>; onChange: (f: (s: VersionState) => void) => () => void; state: () => VersionState }

export function createWatcher(d: WatchDeps): Watcher {
  const now = d.now ?? Date.now, subs = new Set<(s: VersionState) => void>();
  let state: VersionState = "same", last = -Infinity, busy: Promise<VersionState> | null = null;
  const check = (force = false): Promise<VersionState> => {
    if (!d.own || state === "new") return Promise.resolve(state);
    if (busy) return busy;
    if (!force && now() - last < CHECK_MS) return Promise.resolve(state);
    last = now();
    busy = d.load().then((html) => { const live = mainAsset(html); if (live && live !== d.own) { state = "new"; subs.forEach((f) => f(state)); } return state; }, () => state).finally(() => { busy = null; });
    return busy;
  };
  return {
    check, state: () => state, onChange: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    async chunkFailed() {
      if ((await check(true)) !== "new") return; // mất mạng hay lỗi khác: không tải lại
      // Tự tải lại tối đa một lần mỗi 10 phút, và không cắt ngang lúc đang gõ; ngoài ra để thanh nhắc.
      let at = 0;
      try { at = Number(d.storage.getItem(RELOAD_KEY)) || 0; } catch { return; }
      if (d.typing() || now() - at < RELOAD_GAP) return;
      try { d.storage.setItem(RELOAD_KEY, String(now())); } catch { return; }
      d.reload();
    },
  };
}

let watcher: Watcher | null = null;
/** Gắn vào trang: khi quay lại thẻ, định kỳ khi đang hiện, và khi một tệp không tải được. */
export function watchNewVersion(): Watcher {
  if (watcher) return watcher;
  const w = createWatcher({
    own: mainAsset([...document.scripts].map((s) => s.src).join(" ")), load: () => fetch("/", { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))),
    reload: () => window.location.reload(), storage: window.sessionStorage,
    typing: () => { const e = document.activeElement; return e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !["range", "checkbox", "radio", "button"].includes(e.type) && e.value !== "") || (e instanceof HTMLElement && e.isContentEditable); },
  });
  const seen = () => { if (document.visibilityState === "visible") void w.check(); };
  document.addEventListener("visibilitychange", seen); window.addEventListener("focus", seen); window.setInterval(seen, CHECK_MS);
  window.addEventListener("vite:preloadError", () => { void w.chunkFailed(); });
  watcher = w;
  return w;
}
